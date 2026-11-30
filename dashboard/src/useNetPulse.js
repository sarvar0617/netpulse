import { useEffect, useRef, useState, useCallback } from 'react';

const MAX_POINTS = 120; // 120 snapshots x 500 ms = last 60 seconds

/**
 * Connects to the backend WebSocket, keeps the latest snapshot and a
 * rolling latency history for the chart. Reconnects automatically.
 */
export function useNetPulse() {
  const [snapshot, setSnapshot] = useState(null);
  const [history, setHistory] = useState([]);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef(null);

  useEffect(() => {
    let stopped = false;
    let retryTimer;

    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        if (!stopped) retryTimer = setTimeout(connect, 1500);
      };
      ws.onmessage = (event) => {
        const snap = JSON.parse(event.data);
        if (snap.type !== 'snapshot') return;
        setSnapshot(snap);
        setHistory((h) => {
          const point = {
            t: snap.t,
            tcp: snap.lanes.tcp.rttAvg,
            udp: snap.lanes.udp.rttAvg,
            arq: snap.lanes.arq.rttAvg,
          };
          const next = [...h, point];
          return next.length > MAX_POINTS ? next.slice(next.length - MAX_POINTS) : next;
        });
      };
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      wsRef.current?.close();
    };
  }, []);

  const send = useCallback((msg) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) wsRef.current.send(JSON.stringify(msg));
  }, []);

  const reset = useCallback(() => {
    send({ type: 'reset' });
    setHistory([]);
  }, [send]);

  return { snapshot, history, connected, send, reset };
}
