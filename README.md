# NetPulse: TCP vs UDP, live

**A real-time network monitor that makes the difference between TCP and UDP visible.**
Real sockets (`net` + `dgram`), a network simulator that turns a perfect LAN into "bad Wi-Fi", a hand-built reliable-UDP protocol, and a React dashboard that streams it all live.

![NetPulse dashboard](docs/screenshot.jpg)

## The problem it solves

Every networking course says "TCP is reliable, UDP is fast". Almost nobody gets to *see* it: on a local machine both look identical (0.1 ms, 0% loss). NetPulse lets you break the network on purpose and watch, packet by packet, how each protocol reacts. The same tool also works as a simple latency/loss monitor between two machines on your LAN.

## What you see

| Lane | Built on | What happens on a bad network |
|---|---|---|
| **TCP** | `net.Socket`, persistent connection | 0% loss (the kernel hides it), but delays pile up behind slow messages (head-of-line blocking). Handshake time measured separately. |
| **UDP** | `dgram`, raw datagrams | Lost packets simply vanish (red squares). With big jitter, packets arrive out of order. |
| **Reliable UDP** | `dgram` + our own ARQ protocol | Sequence numbers, ACKs, retransmission timeout with RFC 6298 adaptive RTO, Karn's algorithm, exponential backoff. ~100% delivery, with latency spikes (yellow squares). This is a mini re-implementation of what TCP does internally. |

Plus:
- **Network simulator**: packet loss, delay, jitter and probe rate sliders, and presets (Home Wi-Fi, 4G, Satellite, Chaos)
- **Live latency chart** for all three lanes (last 60 s)
- **Packet grid**: the last 120 probes per lane, colored by fate
- **Explain with AI**: sends the last minute of metrics to Claude (or a built-in rule-based analyzer if no API key) and explains what is happening, in English or Uzbek

## Architecture

```
┌──────────────────┐   WebSocket    ┌──────────────────────────────┐   TCP :9001   ┌──────────────┐
│ React dashboard  │ ◀── snapshots ─│ Backend (Node.js)            │ ────────────▶ │ Echo server  │
│ (Vite, Recharts) │ ── settings ──▶│  • LinkSimulator (loss/delay)│   UDP :9002   │  net + dgram │
└──────────────────┘   /ws, /api    │  • TcpLane  • UdpLane        │ ────────────▶ │ (any machine │
                                    │  • ArqLane (reliable UDP)    │ ◀──── echo ── │  on the LAN) │
                                    │  • stats + AI explain        │               └──────────────┘
                                    └──────────────────────────────┘
```

Browsers cannot open raw TCP/UDP sockets, so the backend does all real networking and streams results to the browser over WebSocket (itself a protocol on top of TCP).

**Probe format.** Each probe carries a sequence number. UDP: one JSON datagram per probe; no echo within 1 s means lost. TCP: newline-delimited JSON, because TCP is a byte stream and messages must be framed.

## Run it

Requires Node.js 20.6+.

```bash
npm run setup     # install backend + dashboard dependencies
npm run build     # build the dashboard
npm start         # echo server + backend → open http://localhost:8080
```

Development mode with hot reload: `npm run dev` → http://localhost:5173
Automated check: `npm test` (starts everything, simulates a bad link, verifies UDP loses packets, reliable UDP retransmits, TCP stays lossless).

### Optional

- **Claude explanations:** copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`.
- **Two computers:** run `npm run echo` on laptop B, then on laptop A: `ECHO_HOST=<B's IP> npm start`. Now the numbers are real Wi-Fi numbers.
- **Real kernel-level loss (affects real TCP):** on Linux/WSL `sudo ./scripts/netem.sh on 10 50`; on Windows use [clumsy](https://jagt.github.io/clumsy/).

## Honest limitations

- The in-app loss slider drops datagrams on the **UDP lanes only**. An application cannot drop bytes inside a TCP stream; that happens in the OS kernel. For real TCP loss use netem/clumsy (see above).
- Simulated delay is applied on the sending side, and the TCP handshake timer uses the real network (on localhost it is < 1 ms).
- Free hosts like Vercel/Render don't accept inbound UDP, so this project is meant to run locally or on a VPS.

## Documentation

A full walkthrough (data flow, every file, TCP/UDP concepts, demo script) is in [docs/GUIDE.md](docs/GUIDE.md).

## Project structure

```
echo-server/index.js        TCP + UDP echo server
backend/src/server.js       HTTP + WebSocket, scheduler, snapshots
backend/src/link.js         network simulator (loss, delay, jitter, TCP FIFO)
backend/src/lanes/          tcpLane.js · udpLane.js · arqLane.js
backend/src/stats.js        latency, p95, jitter (RFC 3550), loss, reordering
backend/src/explain.js      Claude API / rule-based explanation
dashboard/src/              React app (components/, useNetPulse.js hook)
scripts/                    start-all, smoke-test, netem.sh
docs/                       GUIDE.md, screenshot
```

## Built with Agentic AI

This project was developed together with an AI agent (Claude). How it was used, what I changed, and what I learned is documented in [AI_LOG.md](AI_LOG.md).

## License

MIT
