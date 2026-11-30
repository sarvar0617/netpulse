// "How it works" section shown under the dashboard: useful when presenting.
export default function Concepts() {
  return (
    <section className="panel concepts">
      <h2>How to read this dashboard</h2>
      <div className="concept-grid">
        <div>
          <h4>1 · Move the loss slider</h4>
          <p>
            Red squares appear in <b>UDP</b>: those datagrams are simply gone. UDP never tells the sender; we only notice
            because a sequence number got no echo within 1 s.
          </p>
        </div>
        <div>
          <h4>2 · Watch Reliable UDP</h4>
          <p>
            Same lossy link, but squares turn <b>yellow</b> instead of red: the message was retransmitted after a timeout
            (RTO). Delivery stays ~100%, latency spikes. This is how TCP stays reliable.
          </p>
        </div>
        <div>
          <h4>3 · Add big jitter</h4>
          <p>
            When jitter is larger than the gap between probes (try <i>Chaos</i>, or 20 probes/s), UDP packets arrive{' '}
            <b>out of order</b> (Reordered counter). TCP keeps order, so one slow message delays
            every message behind it: <b>head-of-line blocking</b>, visible as a higher TCP p95.
          </p>
        </div>
        <div>
          <h4>4 · Real TCP loss</h4>
          <p>
            An app can't drop bytes inside a TCP stream; the OS kernel retransmits them. For real kernel-level loss run{' '}
            <code>scripts/netem.sh</code> (Linux/WSL) or <i>clumsy</i> (Windows) and watch the TCP line jump.
          </p>
        </div>
      </div>
    </section>
  );
}
