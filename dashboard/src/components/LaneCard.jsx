import PacketGrid from './PacketGrid.jsx';

const fmt = (v, unit = 'ms') => (v === null || v === undefined ? '—' : `${v}${unit ? ` ${unit}` : ''}`);

function laneExtras(id, d) {
  if (id === 'tcp')
    return [
      ['Handshake (real)', fmt(d.handshakeMs)],
      ['Reconnects', Math.max(0, (d.connects || 0) - 1)],
    ];
  if (id === 'udp')
    return [
      ['Reordered', d.totals.reordered],
      ['In flight', d.inFlight],
    ];
  return [
    ['Retransmits', d.totals.retransmits],
    ['RTO', fmt(d.rto)],
  ];
}

export default function LaneCard({ lane, data }) {
  if (!data) return null;
  const up = data.state === 'up';
  const delivered = data.totals.sent ? (data.totals.delivered / Math.max(1, data.totals.delivered + data.totals.lost)) * 100 : 0;

  return (
    <article className="panel lane" style={{ '--lane': lane.color }}>
      <header className="lane-head">
        <div>
          <h3>
            <span className="lane-dot" /> {lane.name}
          </h3>
          <code className="lane-tag">{lane.tag}</code>
        </div>
        <span className={`state ${up ? 'state-up' : 'state-down'}`}>{data.state}</span>
      </header>

      <p className="lane-blurb">{lane.blurb}</p>

      <div className="metrics">
        <div className="metric metric-big">
          <span>Latency</span>
          <strong>{fmt(data.rttAvg, '')}<small>ms</small></strong>
        </div>
        <div className="metric metric-big">
          <span>Loss (10s)</span>
          <strong className={data.lossPct > 0 ? 'bad' : ''}>
            {data.lossPct}<small>%</small>
          </strong>
        </div>
        <div className="metric"><span>p95</span><strong>{fmt(data.rttP95)}</strong></div>
        <div className="metric"><span>Jitter</span><strong>{fmt(data.jitter)}</strong></div>
        {laneExtras(lane.id, data).map(([k, v]) => (
          <div className="metric" key={k}><span>{k}</span><strong>{v}</strong></div>
        ))}
      </div>

      <PacketGrid cells={data.grid} />

      <footer className="lane-foot">
        <span>sent {data.totals.sent}</span>
        <span>delivered {data.totals.delivered}</span>
        <span>lost {data.totals.lost}</span>
        <span>{delivered.toFixed(1)}% ok</span>
      </footer>
      {data.lastError && !up && <p className="lane-error">⚠ {data.lastError}: is the echo server running?</p>}
    </article>
  );
}
