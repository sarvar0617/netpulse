// =============================================================
//  TCP lane: a real, persistent TCP connection
//  -------------------------------------------------------------
//  - connect() triggers the 3-way handshake (SYN -> SYN-ACK -> ACK).
//    We time it: that is one full round trip before ANY data can flow.
//  - After that we send newline-framed JSON messages over the stream.
//  - The kernel guarantees delivery and order; we never see a "lost"
//    message, only (with real loss) a slower one.
//  - Every few seconds a SEPARATE short-lived connection is opened and
//    closed just to measure handshake time again.
// =============================================================

import net from 'node:net';
import { performance } from 'node:perf_hooks';
import { LaneStats } from '../stats.js';

export class TcpLane {
  constructor({ host, port, link, timeoutMs, handshakeProbeEveryMs }) {
    this.host = host;
    this.port = port;
    this.link = link;
    this.timeoutMs = timeoutMs;
    this.handshakeProbeEveryMs = handshakeProbeEveryMs;
    this.stats = new LaneStats('tcp');
    this.seq = 0;
    this.pending = new Map(); // seq -> { sentAt, timer }
    this.socket = null;
    this.state = 'down';
    this.buffer = '';
    this.handshakeMs = null;
    this.connects = 0;
    this.stopped = false;
  }

  start() {
    this.stopped = false;
    this.connect();
    this.handshakeTimer = setInterval(() => this.probeHandshake(), this.handshakeProbeEveryMs);
  }

  stop() {
    this.stopped = true;
    clearInterval(this.handshakeTimer);
    clearTimeout(this.reconnectTimer);
    this.failPending();
    this.socket?.destroy();
  }

  connect() {
    this.state = 'connecting';
    const startedAt = performance.now();
    const socket = net.connect({ host: this.host, port: this.port });
    socket.setNoDelay(true);
    this.socket = socket;

    socket.on('connect', () => {
      this.handshakeMs = performance.now() - startedAt;
      this.state = 'up';
      this.connects++;
      this.lastError = null;
    });

    socket.on('data', (chunk) => {
      // Re-assemble messages from the byte stream (see echo-server for why)
      this.buffer += chunk.toString('utf8');
      let i;
      while ((i = this.buffer.indexOf('\n')) !== -1) {
        const line = this.buffer.slice(0, i);
        this.buffer = this.buffer.slice(i + 1);
        this.onLine(line);
      }
    });

    socket.on('error', (err) => {
      this.lastError = err.code || err.message;
    });

    socket.on('close', () => {
      this.state = 'down';
      this.buffer = '';
      this.failPending();
      if (!this.stopped) this.reconnectTimer = setTimeout(() => this.connect(), 1000);
    });
  }

  // Separate connection, only to time SYN -> SYN-ACK -> ACK
  probeHandshake() {
    if (this.state !== 'up') return;
    const startedAt = performance.now();
    const s = net.connect({ host: this.host, port: this.port });
    s.once('connect', () => {
      this.handshakeMs = performance.now() - startedAt;
      s.end();
    });
    s.on('error', () => s.destroy());
    s.setTimeout(3000, () => s.destroy());
  }

  failPending() {
    for (const [seq, p] of this.pending) {
      clearTimeout(p.timer);
      this.stats.onLost(seq);
    }
    this.pending.clear();
  }

  tick() {
    if (this.state !== 'up') return;
    const seq = ++this.seq;
    const sentAt = performance.now();
    this.stats.onSent(seq);

    const timer = setTimeout(() => {
      if (this.pending.delete(seq)) this.stats.onLost(seq);
    }, this.timeoutMs);
    this.pending.set(seq, { sentAt, timer });

    // No shouldDrop() here: an application cannot "lose" bytes in a TCP
    // stream. Only delay (FIFO, order preserved) is simulated.
    const line = JSON.stringify({ lane: 'tcp', seq }) + '\n';
    const socket = this.socket;
    setTimeout(() => {
      if (socket && !socket.destroyed) socket.write(line);
    }, this.link.tcpDelay());
  }

  onLine(line) {
    let data;
    try {
      data = JSON.parse(line);
    } catch {
      return;
    }
    const p = this.pending.get(data.seq);
    if (!p) return;
    clearTimeout(p.timer);
    this.pending.delete(data.seq);
    this.stats.onDelivered(data.seq, performance.now() - p.sentAt);
  }

  reset() {
    this.stats.reset();
  }

  snapshot() {
    this.stats.extra = {
      state: this.state,
      inFlight: this.pending.size,
      handshakeMs: this.handshakeMs === null ? null : Math.round(this.handshakeMs * 100) / 100,
      connects: this.connects,
      lastError: this.lastError || null,
    };
    return this.stats.snapshot();
  }
}
