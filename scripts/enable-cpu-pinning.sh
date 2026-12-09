#!/usr/bin/env bash
# ==============================================================================
# CodeCheck-RUN — Ativar CPU Pinning (cpuManagerPolicy: static) no MicroK8s
# ==============================================================================
# Uso:
#   sudo ./scripts/enable-cpu-pinning.sh [--no-turbo]
#
# O que este script faz (de forma idempotente):
#   1. Configura o kubelet do MicroK8s com:
#        --cpu-manager-policy=static
#        --kube-reserved=cpu=500m,memory=512Mi
#        --system-reserved=cpu=500m,memory=512Mi
#      Com isso, cada Pod trabalhador com requests == limits inteiros
#      (K8S_CPU_REQUEST=1000m, K8S_CPU_LIMIT=1000m, K8S_MEMORY_REQUEST=512Mi,
#      K8S_MEMORY_LIMIT=512Mi — classe Guaranteed) recebe 1 núcleo físico
#      exclusivo no host (evitando migração entre núcleos e cache misses).
#   2. (Opcional) --no-turbo: desativa Turbo Boost no host Linux para evitar
#      oscilação de frequência térmica durante execuções sequenciais.
# ==============================================================================

set -e

KUBELET_ARGS="/var/snap/microk8s/current/args/kubelet"
CPU_STATE_FILE="/var/snap/microk8s/common/var/lib/kubelet/cpu_manager_state"
DISABLE_TURBO=false

for arg in "$@"; do
    case "$arg" in
        --no-turbo) DISABLE_TURBO=true ;;
        *)
            echo "Argumento desconhecido: $arg"
            echo "Uso: sudo $0 [--no-turbo]"
            exit 1
            ;;
    esac
done

if [ "$EUID" -ne 0 ]; then
    echo "[ERRO] Execute como root ou com sudo: sudo $0"
    exit 1
fi

if [ ! -f "$KUBELET_ARGS" ]; then
    echo "[ERRO] Arquivo de configuração do kubelet MicroK8s não encontrado em: $KUBELET_ARGS"
    exit 1
fi

ALTEROU=false

garantir_flag() {
    local prefixo="$1"
    local linha="$2"
    if grep -qE "^${prefixo}=" "$KUBELET_ARGS"; then
        local atual
        atual=$(grep -E "^${prefixo}=" "$KUBELET_ARGS" | tail -n 1)
        if [ "$atual" != "$linha" ]; then
            sed -i "s|^${prefixo}=.*|${linha}|" "$KUBELET_ARGS"
            ALTEROU=true
        fi
    else
        echo "$linha" >> "$KUBELET_ARGS"
        ALTEROU=true
    fi
}

garantir_flag "--cpu-manager-policy" "--cpu-manager-policy=static"
garantir_flag "--kube-reserved" "--kube-reserved=cpu=500m,memory=512Mi"
garantir_flag "--system-reserved" "--system-reserved=cpu=500m,memory=512Mi"

if [ "$ALTEROU" = true ]; then
    echo "[CPU-Pinning] Flags atualizadas em $KUBELET_ARGS."
    if [ -f "$CPU_STATE_FILE" ]; then
        echo "[CPU-Pinning] Removendo estado antigo do CPU Manager ($CPU_STATE_FILE)..."
        rm -f "$CPU_STATE_FILE"
    fi
    echo "[CPU-Pinning] Reiniciando snap.microk8s.daemon-kubelite..."
    systemctl restart snap.microk8s.daemon-kubelite
    echo "[CPU-Pinning] Kubelet reiniciado com cpuManagerPolicy=static."
else
    echo "[CPU-Pinning] Kubelet já estava configurado com cpuManagerPolicy=static."
fi

if [ "$DISABLE_TURBO" = true ]; then
    if [ -w /sys/devices/system/cpu/intel_pstate/no_turbo ]; then
        echo 1 > /sys/devices/system/cpu/intel_pstate/no_turbo
        echo "[CPU-Pinning] Intel Turbo Boost desativado (no_turbo=1)."
    elif [ -w /sys/devices/system/cpu/cpufreq/boost ]; then
        echo 0 > /sys/devices/system/cpu/cpufreq/boost
        echo "[CPU-Pinning] CPU Boost desativado (boost=0)."
    else
        echo "[AVISO] Interface de controle de Turbo Boost não encontrada/gravável neste kernel."
    fi
fi

echo ""
echo "[OK] Configuração concluída."
echo "Pods workers com K8S_CPU_REQUEST=1000m, K8S_CPU_LIMIT=1000m, K8S_MEMORY_REQUEST=512Mi, K8S_MEMORY_LIMIT=512Mi (QoS Guaranteed)"
echo "receberão automaticamente um núcleo exclusivo do CPU Manager."
