// =============================================================
//  LaneStats: turns raw probe events into numbers for the dashboard
// =============================================================

const GRID_SIZE = 120;        // how many recent packets the dashboard grid shows
const WINDOW_MS = 10_000;     // loss% and p95 are measured over the last 10 s
const RTT_WINDOW_MS = 1_000;  // "current latency" = average of the last 1 s

export class LaneStats {
  constructor(name) {
    this.name = name;
    this.reset();
  }

  reset() {
    this.totals = { sent: 0, delivered: 0, lost: 0, retransmits: 0, reordered: 0 };
    this.samples = [];       // { time, ok, rtt }
    this.grid = [];          // { seq, status: 'pending'|'ok'|'retried'|'lost', rtt, tries }
    this.gridIndex = new Map();
    this.jitter = 0;         // RFC 3550 style smoothed jitter
    this.lastRtt = null;
    this.highestSeqSeen = 0;
    this.extra = {};         // lane-specific fields (handshake time, RTO, ...)
  }

  onSent(seq) {
    this.totals.sent++;
    const cell = { seq, status: 'pending', rtt: null, tries: 1 };
    this.grid.push(cell);
    this.gridIndex.set(seq, cell);
    while (this.grid.length > GRID_SIZE) {
      const old = this.grid.shift();
      this.gridIndex.delete(old.seq);
    }
  }

  onRetransmit(seq) {
    this.totals.retransmits++;
    const cell = this.gridIndex.get(seq);
    if (cell) cell.tries++;
  }

  onDelivered(seq, rtt) {
    this.totals.delivered++;
    const now = Date.now();
    this.samples.push({ time: now, ok: true, rtt });

    // Jitter: how much consecutive RTTs differ, smoothed (RFC 3550, 1/16 gain)
    if (this.lastRtt !== null) {
      const d = Math.abs(rtt - this.lastRtt);
      this.jitter += (d - this.jitter) / 16;
    }
    this.lastRtt = rtt;

    // Reordering: an older packet arrived after a newer one already did
    if (seq < this.highestSeqSeen) this.totals.reordered++;
    else this.highestSeqSeen = seq;

    const cell = this.gridIndex.get(seq);
    if (cell) {
      cell.rtt = Math.round(rtt * 10) / 10;
      cell.status = cell.tries > 1 ? 'retried' : 'ok';
    }
  }

  onLost(seq) {
    this.totals.lost++;
    this.samples.push({ time: Date.now(), ok: false, rtt: null });
    const cell = this.gridIndex.get(seq);
    if (cell) cell.status = 'lost';
  }

  snapshot() {
    const now = Date.now();
    this.samples = this.samples.filter((s) => now - s.time <= WINDOW_MS);

    const okRecent = this.samples.filter((s) => s.ok && now - s.time <= RTT_WINDOW_MS);
    const okWindow = this.samples.filter((s) => s.ok).map((s) => s.rtt).sort((a, b) => a - b);
    const resolved = this.samples.length;
    const lostWindow = this.samples.filter((s) => !s.ok).length;

    const avg = okRecent.length
      ? okRecent.reduce((sum, s) => sum + s.rtt, 0) / okRecent.length
      : null;
    const p95 = okWindow.length ? okWindow[Math.min(okWindow.length - 1, Math.floor(okWindow.length * 0.95))] : null;

    const round = (v) => (v === null ? null : Math.round(v * 10) / 10);

    return {
      rttAvg: round(avg),
      rttP95: round(p95),
      jitter: round(this.jitter),
      lossPct: resolved ? round((lostWindow / resolved) * 100) : 0,
      totals: { ...this.totals },
      grid: this.grid.map((c) => ({ s: c.seq, st: c.status, r: c.rtt, n: c.tries })),
      ...this.extra,
    };
  }
}
