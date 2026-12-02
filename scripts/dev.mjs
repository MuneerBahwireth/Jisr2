import { spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

const backendPort = process.env.BACKEND_PORT || '3001';
const frontendPort = process.env.FRONTEND_PORT || process.env.PORT || '3000';
const backendUrl = process.env.BACKEND_URL || `http://127.0.0.1:${backendPort}`;

const children = [
  spawn(npmCmd, ['run', 'dev', '--workspace', '@jisr/backend'], {
    stdio: 'inherit',
    shell: isWindows,
    env: { ...process.env, PORT: backendPort },
  }),
  spawn(npmCmd, ['run', 'dev', '--workspace', '@jisr/frontend'], {
    stdio: 'inherit',
    shell: isWindows,
    env: { ...process.env, FRONTEND_PORT: frontendPort, BACKEND_URL: backendUrl },
  }),
];

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null) {
      if (isWindows && child.pid) {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        child.kill('SIGTERM');
      }
    }
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, stop);
}

for (const child of children) {
  child.on('exit', (code) => {
    stop();
    if (code && !process.exitCode) process.exitCode = code;
  });
}
