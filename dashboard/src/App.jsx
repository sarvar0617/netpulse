import { useNetPulse } from './useNetPulse.js';
import { LANES } from './lanes.js';
import Controls from './components/Controls.jsx';
import LaneCard from './components/LaneCard.jsx';
import LatencyChart from './components/LatencyChart.jsx';
import ExplainPanel from './components/ExplainPanel.jsx';
import Concepts from './components/Concepts.jsx';

export default function App() {
  const { snapshot, history, connected, send, reset } = useNetPulse();

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
            <path d="M3 17h6l3-8 5 15 4-11 2 4h6" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div>
            <h1>NetPulse</h1>
            <p>Live TCP vs UDP monitor: real sockets, simulated bad networks</p>
          </div>
        </div>
        <div className="status">
          <span className={`pill ${connected ? 'pill-on' : 'pill-off'}`}>
            <span className="pulse" /> {connected ? 'live' : 'connecting…'}
          </span>
          {snapshot && (
            <code className="muted">
              echo {snapshot.echo.host} · tcp:{snapshot.echo.tcpPort} · udp:{snapshot.echo.udpPort} · up {snapshot.uptimeS}s
            </code>
          )}
        </div>
      </header>

      {!snapshot ? (
        <div className="panel empty">
          Waiting for the backend… Start it with <code>npm start</code> (or <code>npm run dev</code>).
        </div>
      ) : (
        <>
          <div className="row-top">
            <Controls link={snapshot.link} send={send} reset={reset} />
            <LatencyChart history={history} />
          </div>

          <div className="lanes">
            {LANES.map((l) => (
              <LaneCard key={l.id} lane={l} data={snapshot.lanes[l.id]} />
            ))}
          </div>

          <div className="legend-row">
            <span><i className="cell cell-ok" /> delivered</span>
            <span><i className="cell cell-retried" /> delivered after retransmit</span>
            <span><i className="cell cell-lost" /> lost</span>
            <span><i className="cell cell-pending" /> in flight</span>
          </div>

          <div className="row-bottom">
            <ExplainPanel aiEnabled={snapshot.ai} />
            <Concepts />
          </div>
        </>
      )}

      <footer className="foot muted">
        Built with Node.js <code>net</code> + <code>dgram</code>, WebSocket and React · developed with Agentic AI (see AI_LOG.md)
      </footer>
    </div>
  );
}
