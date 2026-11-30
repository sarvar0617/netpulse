// =============================================================
//  Reliable-UDP lane (ARQ = Automatic Repeat reQuest)
//  -------------------------------------------------------------
//  This lane rebuilds, in ~100 lines, the core idea that makes TCP
//  reliable - on top of unreliable UDP:
//
//    1. Number every message (sequence number)
//    2. Wait for an acknowledgement (here: the echo is the ACK)
//    3. No ACK before the Retransmission TimeOut (RTO)? -> send again
//    4. Adapt the RTO to the measured RTT (RFC 6298):
//         SRTT   = 7/8 * SRTT   + 1/8 * RTT
//         RTTVAR = 3/4 * RTTVAR + 1/4 * |SRTT - RTT|
//         RTO    = SRTT + 4 * RTTVAR
//    5. Karn's algorithm: never take an RTT sample from a message that
//       was retransmitted (we can't know which copy the ACK belongs to)
//    6. Exponential backoff: every retry doubles the RTO
//
//  Result: almost 100% delivery even at 30% loss - but latency spikes
//  every time a retransmission is needed. Exactly what TCP does.
// =============================================================

import dgram from 'node:dgram';
import { performance } from 'node:perf_hooks';
import { LaneStats } from '../stats.js';

export class ArqLane {
  constructor({ host, port, link, arq }) {
    this.host = host;
    this.port = port;
    this.link = link;
    this.opts = arq;
    this.stats = new LaneStats('arq');
    this.seq = 0;
    this.pending = new Map(); // seq -> { firstSentAt, tries, timer, rto }
    this.srtt = null;
    this.rttvar = null;
    this.rto = arq.initialRtoMs;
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
      this.state = 'up';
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
    this.stats.onSent(seq);
    const entry = { firstSentAt: performance.now(), tries: 0, timer: null, rto: this.rto };
    this.pending.set(seq, entry);
    this.transmit(seq, entry);
  }

  transmit(seq, entry) {
    entry.tries++;
    if (entry.tries > 1) this.stats.onRetransmit(seq);

    // Each attempt goes through the lossy link independently
    if (!this.link.shouldDrop()) {
      const payload = Buffer.from(JSON.stringify({ lane: 'arq', seq, try: entry.tries }));
      setTimeout(() => this.socket?.send(payload, this.port, this.host, () => {}), this.link.datagramDelay());
    }

    entry.timer = setTimeout(() => {
      if (!this.pending.has(seq)) return;
      if (entry.tries > this.opts.maxRetries) {
        this.pending.delete(seq);
        this.stats.onLost(seq); // gave up (TCP would eventually reset the connection)
        return;
      }
      entry.rto = Math.min(entry.rto * 2, this.opts.maxRtoMs); // exponential backoff
      this.transmit(seq, entry);
    }, entry.rto);
  }

  onMessage(msg) {
    let data;
    try {
      data = JSON.parse(msg.toString('utf8'));
    } catch {
      return;
    }
    const entry = this.pending.get(data.seq);
    if (!entry) return; // duplicate ACK for something already delivered
    clearTimeout(entry.timer);
    this.pending.delete(data.seq);

    const now = performance.now();
    // From the application's point of view, latency = time from the FIRST send
    this.stats.onDelivered(data.seq, now - entry.firstSentAt);

    // Karn's algorithm: only learn RTT from messages sent exactly once
    if (entry.tries === 1) this.updateRto(now - entry.firstSentAt);
  }

  updateRto(sample) {
    if (this.srtt === null) {
      this.srtt = sample;
      this.rttvar = sample / 2;
    } else {
      this.rttvar = 0.75 * this.rttvar + 0.25 * Math.abs(this.srtt - sample);
      this.srtt = 0.875 * this.srtt + 0.125 * sample;
    }
    this.rto = Math.min(this.opts.maxRtoMs, Math.max(this.opts.minRtoMs, this.srtt + 4 * this.rttvar));
  }

  reset() {
    this.stats.reset();
    this.srtt = null;
    this.rttvar = null;
    this.rto = this.opts.initialRtoMs;
  }

  snapshot() {
    this.stats.extra = {
      state: this.state,
      inFlight: this.pending.size,
      rto: Math.round(this.rto),
      srtt: this.srtt === null ? null : Math.round(this.srtt * 10) / 10,
      lastError: this.lastError || null,
    };
    return this.stats.snapshot();
  }
}
