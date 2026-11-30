import { useEffect, useState } from 'react';

const PRESETS = [
  { name: 'Perfect LAN', lossPct: 0, delayMs: 0, jitterMs: 0 },
  { name: 'Home Wi-Fi', lossPct: 1, delayMs: 15, jitterMs: 10 },
  { name: 'Mobile 4G', lossPct: 3, delayMs: 45, jitterMs: 35 },
  { name: 'Bad Wi-Fi', lossPct: 15, delayMs: 30, jitterMs: 80 },
  { name: 'Satellite', lossPct: 5, delayMs: 300, jitterMs: 60 },
  { name: 'Chaos', lossPct: 35, delayMs: 60, jitterMs: 150 },
];

const SLIDERS = [
  { key: 'lossPct', label: 'Packet loss', unit: '%', min: 0, max: 50, step: 1, hint: 'UDP lanes only' },
  { key: 'delayMs', label: 'Delay', unit: 'ms', min: 0, max: 400, step: 5, hint: 'one-way, all lanes' },
  { key: 'jitterMs', label: 'Jitter', unit: 'ms', min: 0, max: 200, step: 5, hint: 'random extra delay' },
  { key: 'rateHz', label: 'Probe rate', unit: '/s', min: 1, max: 30, step: 1, hint: 'probes per lane' },
];

export default function Controls({ link, send, reset }) {
  const [values, setValues] = useState(link);

  // Adopt the server's values when they change from elsewhere (other tab, first load)
  useEffect(() => {
    if (link) setValues(link);
  }, [link?.lossPct, link?.delayMs, link?.jitterMs, link?.rateHz]);

  if (!values) return null;

  const update = (patch) => {
    const next = { ...values, ...patch };
    setValues(next);
    send({ type: 'link', ...patch });
  };

  const active = PRESETS.find(
    (p) => p.lossPct === values.lossPct && p.delayMs === values.delayMs && p.jitterMs === values.jitterMs,
  );

  return (
    <section className="panel controls">
      <div className="panel-head">
        <h2>Network simulator</h2>
        <button className="ghost" onClick={reset}>Reset stats</button>
      </div>

      <div className="presets">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            className={`chip ${active?.name === p.name ? 'chip-active' : ''}`}
            onClick={() => update({ lossPct: p.lossPct, delayMs: p.delayMs, jitterMs: p.jitterMs })}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="sliders">
        {SLIDERS.map((s) => (
          <label key={s.key} className="slider">
            <div className="slider-top">
              <span>{s.label}</span>
              <strong>
                {values[s.key]}
                <small>{s.unit}</small>
              </strong>
            </div>
            <input
              type="range"
              min={s.min}
              max={s.max}
              step={s.step}
              value={values[s.key]}
              onChange={(e) => update({ [s.key]: Number(e.target.value) })}
            />
            <span className="slider-hint">{s.hint}</span>
          </label>
        ))}
      </div>
    </section>
  );
}
