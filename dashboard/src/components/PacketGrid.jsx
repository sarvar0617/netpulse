// One square per probe (newest on the right).
// green = delivered, yellow = delivered after retransmission, red = lost, grey = waiting
const TITLE = { ok: 'delivered', retried: 'delivered after retry', lost: 'lost', pending: 'in flight' };

export default function PacketGrid({ cells }) {
  const padded = Array.from({ length: Math.max(0, 120 - cells.length) }, (_, i) => ({ s: `e${i}`, st: 'empty' }));
  return (
    <div className="grid" aria-label="last 120 packets">
      {[...padded, ...cells].map((c) => (
        <span
          key={c.s}
          className={`cell cell-${c.st}`}
          title={c.st === 'empty' ? '' : `#${c.s} ${TITLE[c.st]}${c.r != null ? ` · ${c.r} ms` : ''}${c.n > 1 ? ` · ${c.n} tries` : ''}`}
        />
      ))}
    </div>
  );
}
