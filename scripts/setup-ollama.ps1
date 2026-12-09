# ==============================================================================
# CodeCheck-RUN - Setup Automatizado do Ollama (Windows 11 + Ponte Kubernetes)
# ==============================================================================
# Como o Kubernetes/WSL2 no Windows nao faz passthrough de GPUs AMD Radeon
# para conteineres Linux, este script:
#   1. Verifica/instala o Ollama nativamente no Windows;
#   2. Detecta GPU NVIDIA (CUDA) ou AMD Radeon (habilitando OLLAMA_VULKAN=1);
#   3. Sobe o Ollama nativo em OLLAMA_HOST=0.0.0.0:11434 e baixa OLLAMA_MODEL;
#   4. Se houver um cluster Kubernetes local ativo (kubectl cluster-info), cria
#      ou atualiza automaticamente o Service + Endpoints 'ollama-service:11434'
#      apontando para o IP do host, permitindo que os Pods do CodeCheck-RUN
#      acessem http://ollama-service:11434 exatamente como em producao Linux.
# ==============================================================================

$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $ProjectRoot ".env"
$EnvExampleFile = Join-Path $ProjectRoot ".env.example"

function Read-EnvValue {
    param(
        [string]$FilePath,
        [string]$Key
    )
    if (-not (Test-Path $FilePath)) { return $null }
    foreach ($line in Get-Content $FilePath) {
        $trimmed = $line.Trim()
        if ($trimmed -match "^$([regex]::Escape($Key))\s*=\s*(.*)$") {
            $val = $matches[1].Trim()
            if (-not ($val.StartsWith('"') -or $val.StartsWith("'"))) {
                $val = ($val -split '\s+#', 2)[0].Trim()
            }
            if (($val.StartsWith('"') -and $val.EndsWith('"')) -or ($val.StartsWith("'") -and $val.EndsWith("'"))) {
                $val = $val.Substring(1, $val.Length - 2)
            }
            if (-not [string]::IsNullOrWhiteSpace($val)) {
                return $val
            }
        }
    }
    return $null
}

function Find-OllamaExecutable {
    $cmd = Get-Command ollama -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $candidatePaths = @(
        (Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"),
        (Join-Path $env:ProgramFiles "Ollama\ollama.exe")
    )
    foreach ($p in $candidatePaths) {
        if ($p -and (Test-Path $p)) {
            $dir = Split-Path -Parent $p
            if ($env:Path -notlike "*$dir*") {
                $env:Path = "$dir;$env:Path"
            }
            return $p
        }
    }
    return $null
}

function Test-OllamaOnline {
    param([string]$BaseUrl)
    try {
        $resp = Invoke-RestMethod -Uri "$BaseUrl/api/tags" -Method Get -TimeoutSec 2
        return $resp
    } catch {
        return $null
    }
}

function Test-OllamaListeningExternally {
    try {
        $listeners = Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue
        foreach ($l in $listeners) {
            if ($l.LocalAddress -eq "0.0.0.0" -or $l.LocalAddress -eq "::") {
                return $true
            }
        }
    } catch {
        return $false
    }
    return $false
}

function Resolve-K8sHostBridgeIp {
    # 1. Prioridade maxima (Docker Desktop K8s / Kind): resolve host.docker.internal de dentro do no K8s
    $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
    if ($dockerCmd) {
        try {
            $targetNode = (kubectl get nodes -o jsonpath="{.items[0].metadata.name}" 2>$null)
            if (-not [string]::IsNullOrWhiteSpace($targetNode)) {
                $nodeContainerId = (docker ps -q -f "name=^/$targetNode$" 2>$null)
                if (-not [string]::IsNullOrWhiteSpace($nodeContainerId)) {
                    $hostLine = (docker exec $targetNode getent ahostsv4 host.docker.internal 2>$null | Select-Object -First 1)
                    if ($hostLine -match '^(\d+\.\d+\.\d+\.\d+)\s+') {
                        return $matches[1]
                    }
                }
            }
        } catch { }
    }

    # 2. Interface vEthernet (WSL) para clusters rodando dentro do WSL2
    try {
        $wslIp = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Where-Object {
                $_.InterfaceAlias -match 'WSL' -and
                $_.IPAddress -notlike '169.254.*' -and
                $_.IPAddress -ne '127.0.0.1'
            } | Select-Object -First 1 -ExpandProperty IPAddress
        if (-not [string]::IsNullOrWhiteSpace($wslIp)) {
            return $wslIp
        }
    } catch { }

    # 3. Resolucao DNS local de host.docker.internal
    try {
        $dnsIp = [System.Net.Dns]::GetHostAddresses("host.docker.internal") |
            Where-Object { $_.AddressFamily -eq 'InterNetwork' } |
            Select-Object -First 1 -ExpandProperty IPAddressToString
        if (-not [string]::IsNullOrWhiteSpace($dnsIp)) {
            return $dnsIp
        }
    } catch { }

    # 4. Fallback: IPv4 principal da placa Ethernet / Wi-Fi
    try {
        $lanIp = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Where-Object {
                $_.InterfaceAlias -match 'Ethernet|Wi-Fi' -and
                $_.IPAddress -notlike '169.254.*' -and
                $_.IPAddress -ne '127.0.0.1'
            } | Select-Object -First 1 -ExpandProperty IPAddress
        if (-not [string]::IsNullOrWhiteSpace($lanIp)) {
            return $lanIp
        }
    } catch { }

    return $null
}

$OllamaModel = Read-EnvValue -FilePath $EnvFile -Key "OLLAMA_MODEL"
if (-not $OllamaModel) { $OllamaModel = Read-EnvValue -FilePath $EnvExampleFile -Key "OLLAMA_MODEL" }
if (-not $OllamaModel) { $OllamaModel = "qwen2.5-coder:7b" }

$K8sNamespace = Read-EnvValue -FilePath $EnvFile -Key "OLLAMA_K8S_NAMESPACE"
if (-not $K8sNamespace) { $K8sNamespace = Read-EnvValue -FilePath $EnvExampleFile -Key "OLLAMA_K8S_NAMESPACE" }
if (-not $K8sNamespace) { $K8sNamespace = "codecheck" }

$OllamaUrl = "http://localhost:11434"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "CodeCheck-RUN - Inicializacao do Ollama (Windows + K8s)" -ForegroundColor Cyan
Write-Host "   Modelo alvo:   $OllamaModel"
Write-Host "   Namespace K8s: $K8sNamespace"
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Verificar ou instalar o Ollama nativo no Windows
Write-Host "[1/5] Verificando instalacao do Ollama..."
$OllamaBin = Find-OllamaExecutable

if (-not $OllamaBin) {
    Write-Host "      Ollama nao encontrado no PATH." -ForegroundColor Yellow
    $wingetCmd = Get-Command winget -ErrorAction SilentlyContinue
    if ($wingetCmd) {
        Write-Host "      Instalando via winget (Ollama.Ollama)..." -ForegroundColor Cyan
        winget install --id Ollama.Ollama --exact --accept-package-agreements --accept-source-agreements
        Start-Sleep -Seconds 3
        $OllamaBin = Find-OllamaExecutable
    }

    if (-not $OllamaBin) {
        $installerUrl = "https://ollama.com/download/OllamaSetup.exe"
        $installerPath = Join-Path $env:TEMP "OllamaSetup.exe"
        Write-Host "      Nao foi possivel concluir a instalacao automatica via winget." -ForegroundColor Yellow
        try {
            Write-Host "      Baixando instalador oficial em $installerPath ..." -ForegroundColor Cyan
            Invoke-WebRequest -Uri $installerUrl -OutFile $installerPath -UseBasicParsing
            Write-Host "      Instalador baixado! Execute '$installerPath', conclua a instalacao e rode 'npm run ai:init' novamente." -ForegroundColor Green
        } catch {
            Write-Host "      Baixe manualmente o instalador oficial em: https://ollama.com/download/windows" -ForegroundColor Yellow
        }
        exit 1
    }
}
Write-Host "      Ollama encontrado: $OllamaBin" -ForegroundColor Green

# 2. Detectar GPU (NVIDIA CUDA vs. AMD Radeon Vulkan vs. CPU) e configurar variaveis do host
Write-Host "[2/5] Detectando GPU (NVIDIA / AMD Radeon) e configurando ambiente..."
$DetectedMode = "CPU"
$DetectedGpuName = ""

$nvidiaSmi = Get-Command nvidia-smi -ErrorAction SilentlyContinue
if ($nvidiaSmi) {
    try {
        $gpuRaw = (& nvidia-smi --query-gpu=name,compute_cap,memory.total --format=csv,noheader,nounits 2>$null | Select-Object -First 1)
        if ($gpuRaw) {
            $parts = $gpuRaw -split ','
            $gpuName = $parts[0].Trim()
            $computeCap = [double]::Parse($parts[1].Trim(), [System.Globalization.CultureInfo]::InvariantCulture)
            $vramMb = [int]($parts[2].Trim())
            if ($computeCap -ge 5.0 -and $vramMb -ge 2048) {
                $DetectedMode = "NVIDIA_CUDA"
                $DetectedGpuName = "$gpuName (CC $computeCap | VRAM ${vramMb} MiB)"
                Write-Host "      GPU NVIDIA compativel detectada: $DetectedGpuName -> Aceleracao CUDA." -ForegroundColor Green
            }
        }
    } catch { }
}

if ($DetectedMode -eq "CPU") {
    try {
        $amdGpus = Get-CimInstance -ClassName Win32_VideoController -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -match 'AMD|Radeon' }
        $amdGpu = $amdGpus | Select-Object -First 1
        if ($amdGpu) {
            $DetectedMode = "AMD_VULKAN"
            $DetectedGpuName = $amdGpu.Name
            $env:OLLAMA_VULKAN = "1"
            [Environment]::SetEnvironmentVariable("OLLAMA_VULKAN", "1", "User")
            Write-Host "      GPU AMD Radeon detectada: $DetectedGpuName -> OLLAMA_VULKAN=1 habilitado." -ForegroundColor Green
        }
    } catch { }
}

if ($DetectedMode -eq "CPU") {
    Write-Host "      Nenhuma GPU NVIDIA/AMD dedicada detectada -> Modo CPU." -ForegroundColor Yellow
}

# Expor Ollama em 0.0.0.0:11434 para ser acessivel pelos Pods do Kubernetes / WSL2
$env:OLLAMA_HOST = "0.0.0.0:11434"
[Environment]::SetEnvironmentVariable("OLLAMA_HOST", "0.0.0.0:11434", "User")
Write-Host "      Configurado OLLAMA_HOST=0.0.0.0:11434 (acessivel por containers/K8s)." -ForegroundColor Cyan

# 3. Iniciar servidor local (ou reiniciar se estiver preso apenas em 127.0.0.1)
Write-Host "[3/5] Verificando servidor Ollama em 0.0.0.0:11434..."
$tagsResp = Test-OllamaOnline -BaseUrl $OllamaUrl

if ($tagsResp -and -not (Test-OllamaListeningExternally)) {
    Write-Host "      Ollama esta escutando apenas em 127.0.0.1. Reiniciando em 0.0.0.0:11434..." -ForegroundColor Yellow
    Get-Process -Name "ollama" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    $tagsResp = $null
}

if (-not $tagsResp) {
    Write-Host "      Iniciando 'ollama serve' em segundo plano (OLLAMA_HOST=0.0.0.0:11434)..." -ForegroundColor Cyan
    Start-Process -FilePath $OllamaBin -ArgumentList "serve" -WindowStyle Hidden

    $maxWaitSec = 30
    for ($i = 1; $i -le $maxWaitSec; $i++) {
        Start-Sleep -Seconds 1
        $tagsResp = Test-OllamaOnline -BaseUrl $OllamaUrl
        if ($tagsResp) { break }
    }

    if (-not $tagsResp) {
        Write-Host "[ERRO] O servidor Ollama nao respondeu em $OllamaUrl apos ${maxWaitSec}s." -ForegroundColor Red
        exit 1
    }
}
Write-Host "      Servidor Ollama online (acessivel localmente e pela rede K8s)." -ForegroundColor Green

# 4. Garantir download do modelo configurado no .env
Write-Host "[4/5] Verificando presenca do modelo '$OllamaModel'..."
$modeloExiste = $false
if ($tagsResp -and $tagsResp.models) {
    foreach ($m in $tagsResp.models) {
        if ($m.name -eq $OllamaModel -or $m.name -eq "${OllamaModel}:latest") {
            $modeloExiste = $true
            break
        }
    }
}

if ($modeloExiste) {
    Write-Host "      Modelo '$OllamaModel' ja esta disponivel localmente." -ForegroundColor Green
} else {
    Write-Host "      Baixando modelo '$OllamaModel' (pode levar alguns minutos na primeira execucao)..." -ForegroundColor Cyan
    & $OllamaBin pull $OllamaModel
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERRO] Falha ao baixar o modelo '$OllamaModel'." -ForegroundColor Red
        exit $LASTEXITCODE
    }
    Write-Host "      Modelo '$OllamaModel' baixado com sucesso!" -ForegroundColor Green
}

# 5. Ponte transparente para Kubernetes local (Service + Endpoints 'ollama-service')
Write-Host "[5/5] Verificando cluster Kubernetes local para ponte 'ollama-service'..."
$K8sBridgeConfigured = $false
$K8sBridgeIp = $null

$kubectlCmd = Get-Command kubectl -ErrorAction SilentlyContinue
if ($kubectlCmd) {
    $ErrorActionPreference = "Continue"
    $null = kubectl cluster-info 2>&1
    $clusterActive = ($LASTEXITCODE -eq 0)
    $ErrorActionPreference = "Stop"

    if ($clusterActive) {
        $K8sBridgeIp = Resolve-K8sHostBridgeIp
        if (-not [string]::IsNullOrWhiteSpace($K8sBridgeIp)) {
            Write-Host "      Cluster K8s local detectado! Criando/atualizando Service + Endpoints 'ollama-service' -> ${K8sBridgeIp}:11434..." -ForegroundColor Cyan

            $ErrorActionPreference = "Continue"
            $null = kubectl get ns $K8sNamespace 2>&1
            if ($LASTEXITCODE -ne 0) {
                kubectl create ns $K8sNamespace | Out-Null
            }

            # Se existir um Service com selector (ex.: de um deployment anterior), remove para recriar sem selector
            $existingSelector = (kubectl get svc ollama-service -n $K8sNamespace -o jsonpath="{.spec.selector}" 2>$null)
            if (-not [string]::IsNullOrWhiteSpace($existingSelector) -and $existingSelector -ne "{}") {
                kubectl delete svc ollama-service -n $K8sNamespace --ignore-not-found | Out-Null
            }
            $ErrorActionPreference = "Stop"

            $bridgeYaml = @"
apiVersion: v1
kind: Service
metadata:
  name: ollama-service
  namespace: $K8sNamespace
  labels:
    app.kubernetes.io/name: ollama
    app.kubernetes.io/part-of: codecheck-platform
    component: ai-inference
    hardware-mode: windows-host-bridge
spec:
  type: ClusterIP
  ports:
    - name: http
      protocol: TCP
      port: 11434
      targetPort: 11434
---
apiVersion: v1
kind: Endpoints
metadata:
  name: ollama-service
  namespace: $K8sNamespace
  labels:
    app.kubernetes.io/name: ollama
    app.kubernetes.io/part-of: codecheck-platform
    component: ai-inference
    hardware-mode: windows-host-bridge
subsets:
  - addresses:
      - ip: $K8sBridgeIp
    ports:
      - name: http
        port: 11434
        protocol: TCP
"@
            $bridgeYaml | kubectl apply -f - | Out-Null
            if ($LASTEXITCODE -eq 0) {
                $K8sBridgeConfigured = $true
                Write-Host "      Ponte K8s configurada: http://ollama-service.${K8sNamespace}.svc.cluster.local:11434 -> ${K8sBridgeIp}:11434" -ForegroundColor Green
            } else {
                Write-Host "      [AVISO] Nao foi possivel aplicar Service/Endpoints 'ollama-service' no cluster local." -ForegroundColor Yellow
            }
        } else {
            Write-Host "      [AVISO] Cluster K8s ativo, mas nao foi possivel resolver o IP do host/WSL para o Endpoints." -ForegroundColor Yellow
        }
    } else {
        Write-Host "      Nenhum cluster Kubernetes local ativo no momento (ponte K8s ignorada)." -ForegroundColor Yellow
    }
} else {
    Write-Host "      kubectl nao encontrado no PATH (ponte K8s ignorada)." -ForegroundColor Yellow
}

Write-Host "==========================================================" -ForegroundColor Green
Write-Host "Ollama pronto para uso no CodeCheck-RUN (Windows)!" -ForegroundColor Green
Write-Host "   Hardware:     $DetectedMode $(if ($DetectedGpuName) { "($DetectedGpuName)" })" -ForegroundColor Green
Write-Host "   API Host:     http://0.0.0.0:11434" -ForegroundColor Green
Write-Host "   Modelo:       $OllamaModel" -ForegroundColor Green
if ($K8sBridgeConfigured) {
    Write-Host "   URL nos Pods: http://ollama-service:11434 (ou http://ollama-service.${K8sNamespace}.svc.cluster.local:11434)" -ForegroundColor Cyan
}
Write-Host "==========================================================" -ForegroundColor Green
