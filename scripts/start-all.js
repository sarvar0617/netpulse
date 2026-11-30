// Starts the echo server + backend (and, with --dev, the Vite dashboard) in one terminal.
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');

const procs = [];
function run(name, cmd, args, cwd = root) {
  const p = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
  const tag = `[${name}]`.padEnd(11);
  const pipe = (stream, out) =>
    stream.on('data', (d) => d.toString().split('\n').filter(Boolean).forEach((l) => out.write(`${tag} ${l}\n`)));
  pipe(p.stdout, process.stdout);
  pipe(p.stderr, process.stderr);
  p.on('exit', (code) => console.log(`${tag} exited (${code})`));
  procs.push(p);
}

const runEcho = !process.env.ECHO_HOST || ['127.0.0.1', 'localhost'].includes(process.env.ECHO_HOST);
if (runEcho) run('echo', process.execPath, ['echo-server/index.js']);
// Load .env (ANTHROPIC_API_KEY, ECHO_HOST) if present - needs Node 20.6+
const envArgs = fs.existsSync(path.join(root, '.env')) ? ['--env-file=.env'] : [];
setTimeout(() => run('backend', process.execPath, [...envArgs, 'backend/src/server.js']), 300);
if (dev) {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  setTimeout(() => run('dashboard', npm, ['run', 'dev'], path.join(root, 'dashboard')), 600);
}

console.log(dev ? 'Open http://localhost:5173' : 'Open http://localhost:8080');

const stop = () => {
  procs.forEach((p) => p.kill());
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
