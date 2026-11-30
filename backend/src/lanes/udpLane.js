// =============================================================
//  UDP lane: raw, "fire and forget" datagrams
//  -------------------------------------------------------------
//  Every probe is one datagram: {"lane":"udp","seq":N,"t":<send time>}
//  - No connection, no handshake.
//  - No acknowledgement from UDP itself: if the datagram is lost,
//    NOBODY tells us. We only notice because the echo never comes
//    back before the timeout. That is why each probe carries a
//    sequence number.
//  - No ordering: with jitter, seq 42 can arrive before seq 41.
// =============================================================

import dgram from 'node:dgram';
import { performance } from 'node:perf_hooks';
import { LaneStats } from '../stats.js';

export class UdpLane {
  constructor({ host, port, link, timeoutMs }) {
    this.host = host;
    this.port = port;
    this.link = link;
    this.timeoutMs = timeoutMs;
    this.stats = new LaneStats('udp');
    this.seq = 0;
    this.pending = new Map(); // seq -> { sentAt, timer }
    this.socket = null;
    this.state = 'down';
  }

  start() {
    this.socket = dgram.createSocket('udp4');
    this.socket.on('message', (msg) => this.onMessage(msg));
    this.socket.on('error', (err) => {
      this.state = 'down';
      this.lastError = err.code || err.message;
    });
    this.socket.bind(() => {
      this.state = 'up'; // "up" just means our socket is ready - UDP can't know if the peer exists
    });
  }

  stop() {
    for (const p of this.pending.values()) clearTimeout(p.timer);
    this.pending.clear();
    this.socket?.close();
  }

  tick() {
    if (!this.socket || this.state !== 'up') return;
    const seq = ++this.seq;
    const sentAt = performance.now();
    this.stats.onSent(seq);

    const timer = setTimeout(() => {
      // No echo in time -> lost (a late echo is also treated as lost)
      if (this.pending.delete(seq)) this.stats.onLost(seq);
    }, this.timeoutMs);
    this.pending.set(seq, { sentAt, timer });

    if (this.link.shouldDrop()) return; // simulated loss: the datagram never leaves

    const payload = Buffer.from(JSON.stringify({ lane: 'udp', seq, t: Date.now() }));
    setTimeout(() => {
      this.socket?.send(payload, this.port, this.host, (err) => {
        if (err) this.lastError = err.code || err.message;
      });
    }, this.link.datagramDelay());
  }

  onMessage(msg) {
    let data;
    try {
      data = JSON.parse(msg.toString('utf8'));
    } catch {
      return;
    }
    const p = this.pending.get(data.seq);
    if (!p) return; // already timed out
    clearTimeout(p.timer);
    this.pending.delete(data.seq);
    this.stats.onDelivered(data.seq, performance.now() - p.sentAt);
  }

  reset() {
    this.stats.reset();
  }

  snapshot() {
    this.stats.extra = { state: this.state, inFlight: this.pending.size, lastError: this.lastError || null };
    return this.stats.snapshot();
  }
}
