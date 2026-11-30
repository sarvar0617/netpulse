// Shared lane metadata (names, colors, one-line descriptions)
export const LANES = [
  {
    id: 'tcp',
    name: 'TCP',
    tag: 'net.Socket · stream',
    color: '#38bdf8',
    blurb: 'Connection + handshake. Kernel guarantees delivery and order.',
  },
  {
    id: 'udp',
    name: 'UDP',
    tag: 'dgram · datagrams',
    color: '#f59e0b',
    blurb: 'No connection, no ACK, no retry. Fast, but packets can vanish.',
  },
  {
    id: 'arq',
    name: 'Reliable UDP',
    tag: 'UDP + ACK + retransmit',
    color: '#c084fc',
    blurb: 'Our own mini-TCP: sequence numbers, timeouts, adaptive RTO.',
  },
];
