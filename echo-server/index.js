// =============================================================
//  NetPulse Echo Server
//  -------------------------------------------------------------
//  The "target" that the prober measures. It does one job:
//  whatever it receives, it sends straight back.
//
//    TCP  :9001  -> newline-delimited messages, echoed per line
//    UDP  :9002  -> every datagram is echoed back to its sender
//
//  Run it on the same machine or on another laptop in your network
//  (then point the backend at it with ECHO_HOST=<that laptop's IP>).
// =============================================================

import net from 'node:net';
import dgram from 'node:dgram';

const HOST = process.env.ECHO_BIND || '0.0.0.0';
const TCP_PORT = Number(process.env.ECHO_TCP_PORT || 9001);
const UDP_PORT = Number(process.env.ECHO_UDP_PORT || 9002);
const VERBOSE = process.env.ECHO_VERBOSE === '1'; // log every connection

// Counters, printed every 10 s so the terminal stays readable
const counters = { tcpConnections: 0, tcpMessages: 0, udpDatagrams: 0 };

// ---------------- TCP echo ----------------
// TCP is a BYTE STREAM, not a message stream. Two writes on the client
// can arrive as one 'data' chunk, or one write can arrive split in two.
// That is why we "frame" messages with '\n' and split on it here.
const tcpServer = net.createServer((socket) => {
  const peer = `${socket.remoteAddress}:${socket.remotePort}`;
  counters.tcpConnections++;
  if (VERBOSE) console.log(`[tcp] connection from ${peer} (3-way handshake completed)`);

  socket.setNoDelay(true); // disable Nagle's algorithm -> send small packets immediately

  let buffer = '';
  socket.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    let newlineIndex;
    while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newlineIndex);
      buffer = buffer.slice(newlineIndex + 1);
      if (line.length > 0) {
        counters.tcpMessages++;
        socket.write(line + '\n');
      }
    }
  });

  socket.on('error', (err) => VERBOSE && console.log(`[tcp] ${peer} error: ${err.code || err.message}`));
  socket.on('close', () => VERBOSE && console.log(`[tcp] ${peer} closed (FIN / RST)`));
});

tcpServer.listen(TCP_PORT, HOST, () => {
  console.log(`[tcp] echo server listening on ${HOST}:${TCP_PORT}`);
});

// ---------------- UDP echo ----------------
// UDP has no connection. Each datagram arrives on its own, with the
// sender's address attached (rinfo). We just send it back there.
const udpServer = dgram.createSocket('udp4');

udpServer.on('message', (msg, rinfo) => {
  counters.udpDatagrams++;
  udpServer.send(msg, rinfo.port, rinfo.address);
});

udpServer.on('error', (err) => {
  console.error(`[udp] error: ${err.message}`);
});

udpServer.bind(UDP_PORT, HOST, () => {
  console.log(`[udp] echo server listening on ${HOST}:${UDP_PORT}`);
});

setInterval(() => {
  console.log(
    `[stats] tcp handshakes: ${counters.tcpConnections} · tcp messages echoed: ${counters.tcpMessages} · udp datagrams echoed: ${counters.udpDatagrams}`,
  );
}, 10_000).unref();

const shutdown = () => {
  tcpServer.close();
  udpServer.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
