#!/usr/bin/env bash
# ==============================================================================
# CodeCheck-RUN — Setup Unificado do Ollama via Kubernetes (Ubuntu/Linux)
# ==============================================================================
# Centraliza toda a orquestração do Ollama no Kubernetes (MicroK8s/kubectl):
#   - Detecta automaticamente GPU NVIDIA (CC >= 5.0 ou nvidia.com/gpu no cluster)
#     e aplica k8s/ollama-gpu.yaml (ativando `microk8s enable gpu` se preciso);
#   - Sem GPU compatível, aplica k8s/ollama-cpu.yaml com limites do .env e
#     garante OLLAMA_TIMEOUT_MS=180000;
#   - Expõe sempre o mesmo Service interno (`ollama-service:11434`) e persiste
#     modelos no PVC `ollama-models-pvc`.
# ==============================================================================

set -euo pipefail

VERMELHO='\033[0;31m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_SCRIPT="${SCRIPT_DIR}/deploy-ollama-k8s.sh"

if [ ! -f "$DEPLOY_SCRIPT" ]; then
  echo -e "${VERMELHO}[ERRO] Script '${DEPLOY_SCRIPT}' não encontrado.${NC}"
  exit 1
fi

exec bash "$DEPLOY_SCRIPT" "$@"
