// =============================================================
//  NetPulse backend
//  -------------------------------------------------------------
//  1. Runs three probe "lanes" against the echo server (TCP, UDP, ARQ)
//  2. Every 500 ms collects their stats into one snapshot
//  3. Pushes snapshots to every dashboard over WebSocket (/ws)
//  4. Receives link settings (loss/delay/jitter/rate) from the dashboard
//  5. Serves the built dashboard (dashboard/dist) and POST /api/explain
//
//  Why WebSocket? Browsers cannot open raw TCP/UDP sockets, so the
//  backend does the real networking and streams the results.
// =============================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

import { config } from './config.js';
import { LinkSimulator } from './link.js';
import { TcpLane } from './lanes/tcpLane.js';
import { UdpLane } from './lanes/udpLane.js';
import { ArqLane } from './lanes/arqLane.js';
import { explain } from './explain.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '../../dashboard/dist');

// ---------------- lanes ----------------
const link = new LinkSimulator(config.link);
const common = { host: config.echoHost, link };

const lanes = {
  tcp: new TcpLane({
    ...common,
    port: config.echoTcpPort,
    timeoutMs: config.tcpTimeoutMs,
    handshakeProbeEveryMs: config.handshakeProbeEveryMs,
  }),
  udp: new UdpLane({ ...common, port: config.echoUdpPort, timeoutMs: config.udpTimeoutMs }),
  arq: new ArqLane({ ...common, port: config.echoUdpPort, arq: config.arq }),
};

Object.values(lanes).forEach((l) => l.start());

// Probe scheduler: all lanes send one probe per tick, at the same moment,
// so they always experience the same network conditions.
function scheduleProbe() {
  Object.values(lanes).forEach((l) => l.tick());
  probeTimer = setTimeout(scheduleProbe, 1000 / link.rateHz);
}
let probeTimer = setTimeout(scheduleProbe, 500);

// ---------------- snapshots + history ----------------
const startedAt = Date.now();
const history = []; // last 60 s of snapshots, used by /api/explain

function buildSnapshot() {
  const snap = {
    type: 'snapshot',
    t: Date.now(),
    uptimeS: Math.round((Date.now() - startedAt) / 1000),
    echo: { host: config.echoHost, tcpPort: config.echoTcpPort, udpPort: config.echoUdpPort },
    link: link.toJSON(),
    ai: Boolean(config.anthropicApiKey),
    lanes: {
      tcp: lanes.tcp.snapshot(),
      udp: lanes.udp.snapshot(),
      arq: lanes.arq.snapshot(),
    },
  };
  // keep a light copy (without grids) for the explainer
  history.push({ t: snap.t, link: snap.link, lanes: Object.fromEntries(Object.entries(snap.lanes).map(([k, v]) => [k, { ...v, grid: undefined }])) });
  while (history.length > 120) history.shift();
  return snap;
}

// ---------------- HTTP (static dashboard + explain API) ----------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

function serveStatic(req, res) {
  if (!fs.existsSync(DIST)) {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('NetPulse backend is running.\nBuild the dashboard with `npm run build`, or run `npm run dev` and open http://localhost:5173');
    return;
  }
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.normalize(path.join(DIST, urlPath));
  if (!file.startsWith(DIST)) {
    res.writeHead(403).end();
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/api/explain') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', async () => {
      let lang = 'en';
      try {
        lang = JSON.parse(body || '{}').lang || 'en';
      } catch {}
      const result = await explain({
        history: history.slice(-120),
        link: link.toJSON(),
        lang,
        apiKey: config.anthropicApiKey,
        model: config.anthropicModel,
      });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(result));
    });
    return;
  }
  if (req.url === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, uptimeS: Math.round((Date.now() - startedAt) / 1000) }));
    return;
  }
  serveStatic(req, res);
});

// ---------------- WebSocket ----------------
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  ws.send(JSON.stringify(buildSnapshot()));
  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (msg.type === 'link') link.update(msg);
    if (msg.type === 'reset') Object.values(lanes).forEach((l) => l.reset());
  });
});

setInterval(() => {
  if (wss.clients.size === 0) {
    buildSnapshot(); // keep history fresh even with no viewers
    return;
  }
  const data = JSON.stringify(buildSnapshot());
  for (const client of wss.clients) if (client.readyState === 1) client.send(data);
}, config.snapshotIntervalMs);

server.listen(config.httpPort, () => {
  console.log(`[netpulse] backend on http://localhost:${config.httpPort}  (WebSocket: /ws)`);
  console.log(`[netpulse] probing echo server at ${config.echoHost} tcp:${config.echoTcpPort} udp:${config.echoUdpPort}`);
  console.log(`[netpulse] AI explain: ${config.anthropicApiKey ? 'Claude API' : 'rule-based (set ANTHROPIC_API_KEY to use Claude)'}`);
});

const shutdown = () => {
  clearTimeout(probeTimer);
  Object.values(lanes).forEach((l) => l.stop());
  server.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
