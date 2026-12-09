#!/usr/bin/env bash
# ==============================================================================
# CodeCheck-RUN — Orquestração Inteligente do Ollama no Kubernetes (GPU vs. CPU)
# ==============================================================================
# Detecta automaticamente GPU NVIDIA compatível no host (nvidia-smi CC >= 5.0)
# ou no cluster Kubernetes (recurso nvidia.com/gpu nos nós):
#   - Modo GPU: habilita suporte GPU no MicroK8s (se necessário) e aplica
#               k8s/ollama-gpu.yaml (sem estrangulamento de CPU).
#   - Modo CPU: exibe aviso claro, aplica k8s/ollama-cpu.yaml com limites do
#               .env (CPU/RAM/threads) e garante OLLAMA_TIMEOUT_MS=180000.
# Em ambos os modos:
#   - Compartilha o mesmo PVC (ollama-models-pvc) e Service (ollama-service:11434);
#   - Aguarda o Pod ficar Ready e executa `kubectl exec ... ollama pull`.
#
# Uso:
#   ./scripts/deploy-ollama-k8s.sh            # Auto-detecção GPU vs. CPU
#   ./scripts/deploy-ollama-k8s.sh --gpu      # Força manifesto GPU
#   ./scripts/deploy-ollama-k8s.sh --cpu      # Força manifesto CPU
#   ./scripts/deploy-ollama-k8s.sh --dry-run  # Apenas exibe o YAML renderizado
# ==============================================================================

set -euo pipefail

VERDE='\033[0;32m'
AZUL='\033[0;34m'
AMARELO='\033[1;33m'
VERMELHO='\033[0;31m'
NC='\033[0m'

DRY_RUN=false
FORCED_MODE=""

for arg in "$@"; do
  case "$arg" in
    --dry-run)
      DRY_RUN=true
      ;;
    --gpu)
      FORCED_MODE="gpu"
      ;;
    --cpu)
      FORCED_MODE="cpu"
      ;;
    --help|-h)
      echo "Uso: ./scripts/deploy-ollama-k8s.sh [--gpu|--cpu] [--dry-run]"
      exit 0
      ;;
    *)
      echo -e "${VERMELHO}[ERRO] Opção desconhecida: ${arg}${NC}"
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${PROJECT_ROOT}/.env"
ENV_EXAMPLE="${PROJECT_ROOT}/.env.example"
GPU_TEMPLATE="${PROJECT_ROOT}/k8s/ollama-gpu.yaml"
CPU_TEMPLATE="${PROJECT_ROOT}/k8s/ollama-cpu.yaml"

SUDO=""
if [ "${EUID:-$(id -u)}" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
  fi
fi

read_env_var() {
  local file="$1"
  local key="$2"
  if [ ! -f "$file" ]; then
    return 0
  fi
  local line
  line=$(grep -E "^[[:space:]]*${key}=" "$file" | head -n 1 || true)
  if [ -z "$line" ]; then
    return 0
  fi
  local val="${line#*=}"
  val=$(printf '%s' "$val" | tr -d '\r' | sed -E 's/[[:space:]]+#.*$//' | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//')
  val="${val%\"}"
  val="${val#\"}"
  val="${val%\'}"
  val="${val#\'}"
  printf '%s' "$val"
}

upsert_env_var() {
  local key="$1"
  local value="$2"
  if [ ! -f "$ENV_FILE" ]; then
    return 0
  fi
  if grep -qE "^[[:space:]]*${key}=" "$ENV_FILE"; then
    sed -i -E "s|^[[:space:]]*${key}=.*|${key}=${value}|" "$ENV_FILE"
  else
    printf '\n%s=%s\n' "$key" "$value" >> "$ENV_FILE"
  fi
}

resolve_var() {
  local key="$1"
  local default_val="$2"
  local val=""

  val="${!key:-}"
  if [ -z "$val" ]; then
    val="$(read_env_var "$ENV_FILE" "$key")"
  fi
  if [ -z "$val" ]; then
    val="$(read_env_var "$ENV_EXAMPLE" "$key")"
  fi
  if [ -z "$val" ]; then
    val="$default_val"
  fi
  printf '%s' "$val"
}

escape_sed_replacement() {
  printf '%s' "$1" | sed -e 's/[\/&|]/\\&/g'
}

count_cluster_gpus() {
  if [ -z "${KUBECMD:-}" ]; then
    echo "0"
    return 0
  fi
  local raw
  raw=$($KUBECMD get nodes -o jsonpath='{.items[*].status.allocatable.nvidia\.com/gpu}' 2>/dev/null || true)
  local total=0
  for n in $raw; do
    if [[ "$n" =~ ^[0-9]+$ ]]; then
      total=$((total + n))
    fi
  done
  echo "$total"
}

# 1. Carregar variáveis do .env (com defaults seguros)
export OLLAMA_K8S_NAMESPACE="$(resolve_var "OLLAMA_K8S_NAMESPACE" "codecheck")"
export OLLAMA_POD_CPU_REQUEST="$(resolve_var "OLLAMA_POD_CPU_REQUEST" "1000m")"
export OLLAMA_POD_CPU_LIMIT="$(resolve_var "OLLAMA_POD_CPU_LIMIT" "2000m")"
export OLLAMA_POD_MEMORY_REQUEST="$(resolve_var "OLLAMA_POD_MEMORY_REQUEST" "4Gi")"
export OLLAMA_POD_MEMORY_LIMIT="$(resolve_var "OLLAMA_POD_MEMORY_LIMIT" "8Gi")"
export OLLAMA_NUM_THREADS="$(resolve_var "OLLAMA_NUM_THREADS" "4")"
export OLLAMA_PVC_SIZE="$(resolve_var "OLLAMA_PVC_SIZE" "10Gi")"
export OLLAMA_MODEL="$(resolve_var "OLLAMA_MODEL" "qwen2.5-coder:7b")"
export OLLAMA_TIMEOUT_MS="$(resolve_var "OLLAMA_TIMEOUT_MS" "180000")"

# 2. Detectar cliente Kubernetes (MicroK8s prioritário)
IS_MICROK8S=false
KUBECMD=""
if command -v microk8s >/dev/null 2>&1; then
  KUBECMD="microk8s kubectl"
  IS_MICROK8S=true
elif command -v kubectl >/dev/null 2>&1; then
  KUBECMD="kubectl"
fi

if [ "$DRY_RUN" = false ] && [ -z "$KUBECMD" ]; then
  echo -e "${VERMELHO}[ERRO] Nem 'microk8s' nem 'kubectl' encontrados no PATH.${NC}"
  exit 1
fi

# 3. Auto-detecção de GPU NVIDIA compatível (host nvidia-smi CC >= 5.0 OU cluster nvidia.com/gpu)
HAS_HOST_GPU=false
GPU_NAME=""
GPU_CC=""
GPU_VRAM_MB=0

if command -v nvidia-smi >/dev/null 2>&1; then
  GPU_LINE=$(nvidia-smi --query-gpu=name,compute_cap,memory.total --format=csv,noheader,nounits 2>/dev/null | head -n 1 || true)
  if [ -n "$GPU_LINE" ]; then
    GPU_NAME=$(echo "$GPU_LINE" | awk -F',' '{gsub(/^[ \t]+|[ \t]+$/, "", $1); print $1}')
    GPU_CC=$(echo "$GPU_LINE" | awk -F',' '{gsub(/^[ \t]+|[ \t]+$/, "", $2); print $2}')
    GPU_VRAM_MB=$(echo "$GPU_LINE" | awk -F',' '{gsub(/^[ \t]+|[ \t]+$/, "", $3); print int($3)}')
    CC_OK=$(awk -v cc="${GPU_CC:-0}" 'BEGIN { print (cc + 0 >= 5.0) ? "1" : "0" }')
    if [ "$CC_OK" = "1" ] && [ "${GPU_VRAM_MB:-0}" -ge 2048 ]; then
      HAS_HOST_GPU=true
    fi
  fi
fi

CLUSTER_GPU_COUNT="0"
if [ "$DRY_RUN" = false ] || [ -z "$FORCED_MODE" ]; then
  CLUSTER_GPU_COUNT="$(count_cluster_gpus)"
fi

if [ -n "$FORCED_MODE" ]; then
  MODE="$FORCED_MODE"
elif [ "$HAS_HOST_GPU" = true ] || [ "${CLUSTER_GPU_COUNT:-0}" -gt 0 ]; then
  MODE="gpu"
else
  MODE="cpu"
fi

if [ "$MODE" = "gpu" ]; then
  TEMPLATE_FILE="$GPU_TEMPLATE"
  ACTIVE_DEPLOYMENT="ollama-gpu-worker"
  INACTIVE_DEPLOYMENT="ollama-cpu-worker"
else
  TEMPLATE_FILE="$CPU_TEMPLATE"
  ACTIVE_DEPLOYMENT="ollama-cpu-worker"
  INACTIVE_DEPLOYMENT="ollama-gpu-worker"
fi

if [ ! -f "$TEMPLATE_FILE" ]; then
  echo -e "${VERMELHO}[ERRO] Template '${TEMPLATE_FILE}' não encontrado.${NC}"
  exit 1
fi

# 4. Renderizar manifesto escolhido (envsubst com fallback automático para sed)
RENDERED_MANIFEST="$(mktemp)"
trap 'rm -f "$RENDERED_MANIFEST"' EXIT

ENVSUBST_VARS='${OLLAMA_K8S_NAMESPACE} ${OLLAMA_POD_CPU_REQUEST} ${OLLAMA_POD_CPU_LIMIT} ${OLLAMA_POD_MEMORY_REQUEST} ${OLLAMA_POD_MEMORY_LIMIT} ${OLLAMA_NUM_THREADS} ${OLLAMA_PVC_SIZE}'

if command -v envsubst >/dev/null 2>&1; then
  envsubst "$ENVSUBST_VARS" < "$TEMPLATE_FILE" > "$RENDERED_MANIFEST"
else
  sed \
    -e "s|\${OLLAMA_K8S_NAMESPACE}|$(escape_sed_replacement "$OLLAMA_K8S_NAMESPACE")|g" \
    -e "s|\${OLLAMA_POD_CPU_REQUEST}|$(escape_sed_replacement "$OLLAMA_POD_CPU_REQUEST")|g" \
    -e "s|\${OLLAMA_POD_CPU_LIMIT}|$(escape_sed_replacement "$OLLAMA_POD_CPU_LIMIT")|g" \
    -e "s|\${OLLAMA_POD_MEMORY_REQUEST}|$(escape_sed_replacement "$OLLAMA_POD_MEMORY_REQUEST")|g" \
    -e "s|\${OLLAMA_POD_MEMORY_LIMIT}|$(escape_sed_replacement "$OLLAMA_POD_MEMORY_LIMIT")|g" \
    -e "s|\${OLLAMA_NUM_THREADS}|$(escape_sed_replacement "$OLLAMA_NUM_THREADS")|g" \
    -e "s|\${OLLAMA_PVC_SIZE}|$(escape_sed_replacement "$OLLAMA_PVC_SIZE")|g" \
    "$TEMPLATE_FILE" > "$RENDERED_MANIFEST"
fi

if [ "$DRY_RUN" = true ]; then
  cat "$RENDERED_MANIFEST"
  exit 0
fi

echo -e "${AZUL}==================================================================${NC}"
echo -e "${AZUL}   CodeCheck-RUN — Orquestração Kubernetes do Ollama              ${NC}"
echo -e "${AZUL}   Modo selecionado: ${MODE^^} ($(basename "$TEMPLATE_FILE"))${NC}"
echo -e "${AZUL}   Namespace:        ${OLLAMA_K8S_NAMESPACE}${NC}"
echo -e "${AZUL}   PVC Storage:      ${OLLAMA_PVC_SIZE} (/root/.ollama)${NC}"
echo -e "${AZUL}   Modelo alvo:      ${OLLAMA_MODEL}${NC}"
if [ "$MODE" = "gpu" ]; then
  if [ "$HAS_HOST_GPU" = true ]; then
    echo -e "${VERDE}   GPU Host:         ${GPU_NAME} (CC ${GPU_CC} | VRAM ${GPU_VRAM_MB} MiB)${NC}"
  fi
  echo -e "${VERDE}   GPUs no Cluster:  ${CLUSTER_GPU_COUNT} (recurso nvidia.com/gpu: 1, sem limite artificial de CPU)${NC}"
else
  echo -e "${AMARELO}   [AVISO — MODO CPU] Nenhuma GPU NVIDIA compatível (CC >= 5.0) detectada no host/cluster.${NC}"
  echo -e "${AMARELO}   Limites CPU/RAM:  CPU ${OLLAMA_POD_CPU_REQUEST}/${OLLAMA_POD_CPU_LIMIT} (threads=${OLLAMA_NUM_THREADS}) | RAM ${OLLAMA_POD_MEMORY_REQUEST}/${OLLAMA_POD_MEMORY_LIMIT}${NC}"
  echo -e "${AMARELO}   Timeout IA:       180000 ms (3 minutos garantidos para inferência em CPU)${NC}"
fi
echo -e "${AZUL}==================================================================${NC}"

# 5. Garantir suporte GPU no cluster quando em modo GPU
if [ "$MODE" = "gpu" ]; then
  echo -e "\n${AZUL}[1/4] Verificando NVIDIA Device Plugin no cluster Kubernetes...${NC}"
  CLUSTER_GPU_COUNT="$(count_cluster_gpus)"
  if [ "${CLUSTER_GPU_COUNT:-0}" -eq 0 ]; then
    if [ "$IS_MICROK8S" = true ]; then
      echo -e "${AMARELO}      Recurso 'nvidia.com/gpu' ainda não exposto. Ativando 'microk8s enable gpu'...${NC}"
      $SUDO microk8s enable gpu
      echo -e "      Aguardando nós anunciarem 'nvidia.com/gpu' (até 90s)..."
      for _ in $(seq 1 30); do
        CLUSTER_GPU_COUNT="$(count_cluster_gpus)"
        if [ "${CLUSTER_GPU_COUNT:-0}" -gt 0 ]; then
          break
        fi
        sleep 3
      done
    fi
  fi

  if [ "${CLUSTER_GPU_COUNT:-0}" -eq 0 ]; then
    echo -e "${VERMELHO}[ERRO] O cluster Kubernetes não expõe o recurso 'nvidia.com/gpu'.${NC}"
    echo -e "${AMARELO}Verifique o NVIDIA Container Toolkit / Device Plugin (no MicroK8s: 'microk8s enable gpu') ou execute com '--cpu'.${NC}"
    exit 1
  fi
  echo -e "${VERDE}      Cluster pronto com ${CLUSTER_GPU_COUNT} GPU(s) alocável(is) ('nvidia.com/gpu').${NC}"
else
  echo -e "\n${AZUL}[1/4] Modo CPU ativo — garantindo OLLAMA_TIMEOUT_MS=180000 no .env...${NC}"
  export OLLAMA_TIMEOUT_MS="180000"
  upsert_env_var "OLLAMA_TIMEOUT_MS" "180000"
fi

# 6. Garantir namespace, remover deployment do modo oposto (evita conflito de PVC RWO) e aplicar manifesto
echo -e "\n${AZUL}[2/4] Aplicando manifesto '$(basename "$TEMPLATE_FILE")' no namespace '${OLLAMA_K8S_NAMESPACE}'...${NC}"
$KUBECMD get ns "$OLLAMA_K8S_NAMESPACE" >/dev/null 2>&1 || $KUBECMD create ns "$OLLAMA_K8S_NAMESPACE"

if $KUBECMD get deployment "$INACTIVE_DEPLOYMENT" -n "$OLLAMA_K8S_NAMESPACE" >/dev/null 2>&1; then
  echo -e "${AMARELO}      Removendo deployment anterior '${INACTIVE_DEPLOYMENT}' para liberar o PVC 'ollama-models-pvc'...${NC}"
  $KUBECMD delete deployment "$INACTIVE_DEPLOYMENT" -n "$OLLAMA_K8S_NAMESPACE" --ignore-not-found=true
  $KUBECMD wait --for=delete pod -l "app=${INACTIVE_DEPLOYMENT}" -n "$OLLAMA_K8S_NAMESPACE" --timeout=90s >/dev/null 2>&1 || true
fi

$KUBECMD apply -f "$RENDERED_MANIFEST"

# 7. Aguardar rollout e Pod Ready
echo -e "\n${AZUL}[3/4] Aguardando Pod '${ACTIVE_DEPLOYMENT}' atingir estado Ready...${NC}"
$KUBECMD rollout status "deployment/${ACTIVE_DEPLOYMENT}" -n "$OLLAMA_K8S_NAMESPACE" --timeout=300s
$KUBECMD wait --for=condition=Ready pod -l "app=${ACTIVE_DEPLOYMENT}" -n "$OLLAMA_K8S_NAMESPACE" --timeout=180s

POD_NAME=$($KUBECMD get pod -l "app=${ACTIVE_DEPLOYMENT}" -n "$OLLAMA_K8S_NAMESPACE" \
  -o jsonpath='{.items[?(@.status.phase=="Running")].metadata.name}' | awk '{print $1}')

if [ -z "$POD_NAME" ]; then
  POD_NAME=$($KUBECMD get pod -l "app=${ACTIVE_DEPLOYMENT}" -n "$OLLAMA_K8S_NAMESPACE" \
    -o jsonpath='{.items[0].metadata.name}')
fi

if [ -z "$POD_NAME" ]; then
  echo -e "${VERMELHO}[ERRO] Não foi possível identificar o Pod '${ACTIVE_DEPLOYMENT}' no namespace '${OLLAMA_K8S_NAMESPACE}'.${NC}"
  exit 1
fi
echo -e "${VERDE}      Pod ativo: ${POD_NAME}${NC}"

# 8. Baixar/verificar modelo no PVC persistente (/root/.ollama)
echo -e "\n${AZUL}[4/4] Garantindo modelo '${OLLAMA_MODEL}' dentro do volume persistente (/root/.ollama)...${NC}"
$KUBECMD exec -n "$OLLAMA_K8S_NAMESPACE" "$POD_NAME" -- ollama pull "$OLLAMA_MODEL"

CLUSTER_OLLAMA_URL="http://ollama-service.${OLLAMA_K8S_NAMESPACE}.svc.cluster.local:11434"
upsert_env_var "OLLAMA_BASE_URL" "$CLUSTER_OLLAMA_URL"
upsert_env_var "OLLAMA_MODEL" "$OLLAMA_MODEL"
upsert_env_var "OLLAMA_NUM_CTX" "$(resolve_var "OLLAMA_NUM_CTX" "4096")"
upsert_env_var "OLLAMA_TIMEOUT_MS" "$OLLAMA_TIMEOUT_MS"

echo -e "\n${VERDE}==================================================================${NC}"
echo -e "${VERDE}Ollama (${MODE^^}) orquestrado no Kubernetes e modelo '${OLLAMA_MODEL}' pronto!${NC}"
echo -e "${VERDE}   Deployment:      ${ACTIVE_DEPLOYMENT} (Pod: ${POD_NAME})${NC}"
echo -e "${VERDE}   Service interno: ${CLUSTER_OLLAMA_URL}${NC}"
echo -e "${VERDE}   PVC persistente: ollama-models-pvc (${OLLAMA_PVC_SIZE})${NC}"
echo -e "${VERDE}==================================================================${NC}"
