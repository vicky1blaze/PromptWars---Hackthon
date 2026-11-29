import { spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

function startProcess(label, args) {
  const child = spawn(npmCmd, args, {
    stdio: 'inherit',
    shell: isWindows
  });

  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${label}] exited with code ${code}`);
    }
  });

  return child;
}

const backend = startProcess('backend', ['--workspace=backend', 'run', 'dev']);
const frontend = startProcess('frontend', ['--workspace=frontend', 'run', 'dev']);

function shutdown() {
  backend.kill('SIGINT');
  frontend.kill('SIGINT');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
