import { useState } from 'react';

export default function ExplainPanel({ aiEnabled }) {
  const [lang, setLang] = useState('en');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const run = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/explain', { method: 'POST', body: JSON.stringify({ lang }) });
      setResult(await res.json());
    } catch (e) {
      setResult({ source: 'error', text: `Request failed: ${e.message}` });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="panel explain">
      <div className="panel-head">
        <h2>✨ Explain what's happening</h2>
        <div className="seg">
          {['uz', 'en'].map((l) => (
            <button key={l} className={lang === l ? 'seg-on' : ''} onClick={() => setLang(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <p className="muted">
        Sends the last 60 s of metrics to {aiEnabled ? 'Claude' : 'the built-in analyzer (set ANTHROPIC_API_KEY for Claude)'} and
        explains the numbers in plain language.
      </p>
      <button className="primary" onClick={run} disabled={loading}>
        {loading ? 'Analyzing…' : 'Explain'}
      </button>
      {result && (
        <div className="explain-out">
          {result.warning && <p className="muted">{result.warning}</p>}
          <pre>{result.text}</pre>
          <span className="muted">source: {result.source === 'ai' ? 'Claude' : 'rule-based analyzer'}</span>
        </div>
      )}
    </section>
  );
}
