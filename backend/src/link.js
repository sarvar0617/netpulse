// =============================================================
//  LinkSimulator: makes a perfect local network "bad" on purpose
//  -------------------------------------------------------------
//  On localhost every packet arrives in ~0.1 ms and nothing is lost,
//  so you would never SEE the difference between TCP and UDP.
//  This class adds, on the sending side:
//    - loss    : drop X% of outgoing datagrams (UDP lanes only)
//    - delay   : fixed extra one-way delay
//    - jitter  : random extra delay in [0, jitter]
//
//  IMPORTANT (honest limitation):
//  We can NOT drop packets inside a real TCP connection from Node.js.
//  TCP segments are handled by the operating system kernel, which
//  retransmits them automatically. For REAL loss on TCP use the
//  netem script (scripts/netem.sh, Linux/WSL) or "clumsy" on Windows.
//  The "Reliable UDP" lane re-implements what TCP does internally,
//  so you can watch retransmissions happen.
// =============================================================

export class LinkSimulator {
  constructor({ lossPct = 0, delayMs = 0, jitterMs = 0, rateHz = 10 } = {}) {
    this.lossPct = lossPct;
    this.delayMs = delayMs;
    this.jitterMs = jitterMs;
    this.rateHz = rateHz;
    this.tcpQueueFreeAt = 0; // see tcpDelay()
  }

  update(partial) {
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v)));
    if (partial.lossPct !== undefined) this.lossPct = clamp(partial.lossPct, 0, 90);
    if (partial.delayMs !== undefined) this.delayMs = clamp(partial.delayMs, 0, 2000);
    if (partial.jitterMs !== undefined) this.jitterMs = clamp(partial.jitterMs, 0, 1000);
    if (partial.rateHz !== undefined) this.rateHz = clamp(partial.rateHz, 1, 50);
  }

  toJSON() {
    return {
      lossPct: this.lossPct,
      delayMs: this.delayMs,
      jitterMs: this.jitterMs,
      rateHz: this.rateHz,
    };
  }

  /** Should this datagram be dropped? */
  shouldDrop() {
    return Math.random() * 100 < this.lossPct;
  }

  /** Delay for a single datagram. Different packets get different delays,
   *  so they can overtake each other -> UDP reordering becomes visible. */
  datagramDelay() {
    return this.delayMs + Math.random() * this.jitterMs;
  }

  /** Delay for a TCP write. TCP guarantees ORDER, so a later message can
   *  never arrive before an earlier one. We model that with a FIFO:
   *  a message cannot leave before the previous one has left.
   *  (This is the root of TCP "head-of-line blocking".) */
  tcpDelay() {
    const now = Date.now();
    const wanted = now + this.delayMs + Math.random() * this.jitterMs;
    const sendAt = Math.max(wanted, this.tcpQueueFreeAt);
    this.tcpQueueFreeAt = sendAt;
    return sendAt - now;
  }
}
