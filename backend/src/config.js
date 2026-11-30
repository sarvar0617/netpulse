// Central configuration. Everything can be overridden with environment variables.

export const config = {
  // Where the echo server lives (can be another computer on your LAN)
  echoHost: process.env.ECHO_HOST || '127.0.0.1',
  echoTcpPort: Number(process.env.ECHO_TCP_PORT || 9001),
  echoUdpPort: Number(process.env.ECHO_UDP_PORT || 9002),

  // Backend HTTP + WebSocket server (dashboard connects here)
  httpPort: Number(process.env.PORT || 8080),

  // How often the backend pushes a snapshot to the dashboard
  snapshotIntervalMs: 500,

  // UDP: if no echo arrives within this time, the probe counts as lost
  udpTimeoutMs: 1000,

  // TCP: if no echo within this time something is seriously wrong
  tcpTimeoutMs: 5000,

  // Reliable-UDP (ARQ) lane
  arq: {
    initialRtoMs: 300,
    minRtoMs: 100,
    maxRtoMs: 2000,
    maxRetries: 8,
  },

  // How often to open a brand-new TCP connection just to time the handshake
  handshakeProbeEveryMs: 3000,

  // Starting values of the link simulator (changed live from the dashboard)
  link: {
    lossPct: 0,
    delayMs: 0,
    jitterMs: 0,
    rateHz: 10,
  },

  // AI explain (optional). Without a key, a rule-based explanation is used.
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  anthropicModel: process.env.NETPULSE_MODEL || 'claude-sonnet-5-5',
};
