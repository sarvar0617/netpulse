import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { LANES } from '../lanes.js';

export default function LatencyChart({ history }) {
  const now = history.length ? history[history.length - 1].t : 0;
  const data = history.map((p) => ({ ...p, x: Math.round((p.t - now) / 1000) }));

  return (
    <section className="panel chart">
      <div className="panel-head">
        <h2>Latency · last 60 s</h2>
        <span className="muted">avg round-trip per 1 s window</span>
      </div>
      <div className="chart-box">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#1e293b" vertical={false} />
            <XAxis dataKey="x" stroke="#64748b" tickFormatter={(v) => `${v}s`} minTickGap={40} fontSize={12} />
            <YAxis stroke="#64748b" unit=" ms" width={64} fontSize={12} allowDecimals={false} />
            <Tooltip
              contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8 }}
              labelFormatter={(v) => `${v}s`}
              formatter={(v, name) => [v === null ? '—' : `${v} ms`, name]}
            />
            <Legend wrapperStyle={{ fontSize: 13 }} />
            {LANES.map((l) => (
              <Line
                key={l.id}
                type="monotone"
                dataKey={l.id}
                name={l.name}
                stroke={l.color}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
