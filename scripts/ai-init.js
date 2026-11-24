const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const bestEffort = process.argv.includes('--best-effort');

// Dentro de container Docker ou Pod Kubernetes, o Ollama roda fora do container Node.js
// (via Service `ollama-service:11434` no cluster), portanto não executa setup de host.
if (
    process.env.SKIP_AI_INIT === '1' ||
    process.env.KUBERNETES_SERVICE_HOST ||
    fs.existsSync('/.dockerenv')
) {
    process.exit(0);
}

const platform = process.platform;
const scriptsDir = __dirname;

let command;
let args;

if (platform === 'win32') {
    command = 'powershell';
    args = [
        '-NoProfile',
        '-ExecutionPolicy', 'Bypass',
        '-File', path.join(scriptsDir, 'setup-ollama.ps1')
    ];
} else if (platform === 'linux') {
    command = 'bash';
    args = [path.join(scriptsDir, 'setup-ollama.sh')];
} else {
    console.warn(`[ai:init] Sistema operacional não suportado automaticamente: ${platform}.`);
    process.exit(bestEffort ? 0 : 1);
}

const result = spawnSync(command, args, { stdio: 'inherit' });
if (result.error) {
    console.warn(`[ai:init] Aviso ao executar ${command}:`, result.error.message);
    process.exit(bestEffort ? 0 : 1);
}

const exitCode = result.status ?? 0;
if (exitCode !== 0 && bestEffort) {
    console.warn(`[ai:init] Inicialização do Ollama terminou com código ${exitCode}. A aplicação continuará iniciando normalmente (IA em modo Offline).`);
    process.exit(0);
}

process.exit(exitCode);
