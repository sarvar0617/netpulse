// Smoke test: starts echo + backend, applies a bad network, checks that
// UDP loses packets, Reliable UDP retransmits, and TCP stays lossless.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env, PORT: '8099', ECHO_TCP_PORT: '9101', ECHO_UDP_PORT: '9102' };
const echo = spawn(process.execPath, ['echo-server/index.js'], { cwd: root, env, stdio: 'ignore' });
const backend = spawn(process.execPath, ['backend/src/server.js'], { cwd: root, env, stdio: 'ignore' });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let last;
let failed = false;
const check = (cond, msg) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!cond) failed = true;
};

try {
  await wait(1200);
  const ws = new WebSocket('ws://localhost:8099/ws');
  ws.on('message', (d) => (last = JSON.parse(d.toString())));
  await new Promise((r, j) => {
    ws.once('open', r);
    ws.once('error', j);
  });

  await wait(2500);
  check(last.lanes.tcp.state === 'up', `TCP connected, handshake ${last.lanes.tcp.handshakeMs} ms`);
  check(last.lanes.udp.totals.delivered > 10, `UDP delivered ${last.lanes.udp.totals.delivered} on clean link`);
  check(last.lanes.udp.lossPct === 0, 'clean link -> 0% UDP loss');

  ws.send(JSON.stringify({ type: 'reset' }));
  ws.send(JSON.stringify({ type: 'link', lossPct: 25, delayMs: 30, jitterMs: 40, rateHz: 20 }));
  await wait(7000);

  const { tcp, udp, arq } = last.lanes;
  console.log('      udp', udp.lossPct + '% loss', 'reordered', udp.totals.reordered);
  console.log('      arq', arq.lossPct + '% loss', 'retransmits', arq.totals.retransmits, 'rto', arq.rto);
  console.log('      tcp', tcp.lossPct + '% loss', 'rtt', tcp.rttAvg, 'p95', tcp.rttP95);
  check(udp.lossPct > 10 && udp.lossPct < 45, `UDP loss ~25% under bad link (got ${udp.lossPct}%)`);
  check(arq.totals.retransmits > 5, `Reliable UDP retransmitted (${arq.totals.retransmits})`);
  check(arq.lossPct < 2, `Reliable UDP delivered nearly all (${arq.lossPct}% loss)`);
  check(tcp.lossPct === 0, 'TCP 0% loss');
  check(tcp.rttAvg >= 30, `TCP feels the delay (rtt ${tcp.rttAvg} ms)`);

  const res = await fetch('http://localhost:8099/api/explain', { method: 'POST', body: JSON.stringify({ lang: 'uz' }) });
  const ex = await res.json();
  check(ex.text && ex.text.length > 50, `explain endpoint answered (${ex.source})`);
  console.log('\n' + ex.text + '\n');
  ws.close();
} catch (e) {
  console.error(e);
  failed = true;
} finally {
  echo.kill();
  backend.kill();
  process.exit(failed ? 1 : 0);
}
