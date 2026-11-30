# NetPulse: How It Works

A walkthrough of the project: how data flows, what each file does, the networking concepts behind it, and how to demo it.

---

## 1. The project in one sentence

Three probe "lanes" (**TCP**, **UDP** and **Reliable UDP**) send messages to an echo server at the same time. We deliberately degrade the network (loss, delay, jitter) and watch, live, how each protocol reacts.

## 2. How data flows

```
React (browser)  ⇄ WebSocket ⇄  Backend (Node.js)  ⇄ TCP/UDP ⇄  Echo server
```

1. Every 100 ms (10/s by default) the backend sends one **probe** through each lane.
2. The echo server sends it back unchanged.
3. The backend computes `receive time − send time` = **RTT (latency)**.
4. Every 500 ms all statistics are bundled into one JSON snapshot and pushed to the browser over WebSocket.
5. React renders it as a chart and a grid of colored squares.

**Why WebSocket?** For security reasons, browsers cannot open raw TCP or UDP sockets. The backend does the real networking; the browser only displays the results.

## 3. Files and what they do

| File | Purpose |
|---|---|
| `echo-server/index.js` | TCP (9001) and UDP (9002) echo server; sends back whatever it receives |
| `backend/src/lanes/tcpLane.js` | Persistent TCP connection; measures handshake time, frames messages with `\n` |
| `backend/src/lanes/udpLane.js` | Plain UDP; every packet has a `seq`; no reply within 1 s means "lost" |
| `backend/src/lanes/arqLane.js` | Our own "mini-TCP" on top of UDP: ACKs, timeouts, retransmission |
| `backend/src/link.js` | Network simulator: loss %, delay, jitter |
| `backend/src/stats.js` | Computes average RTT, p95, jitter, loss %, reordering |
| `backend/src/server.js` | Orchestrates everything: scheduler, WebSocket, `/api/explain` |
| `backend/src/explain.js` | Explanation via Claude, or a rule-based fallback |
| `dashboard/src/useNetPulse.js` | React hook: connects to the WebSocket and stores the data |
| `dashboard/src/components/*` | UI pieces: sliders, lane cards, chart, packet grid |

## 4. Key concepts

**TCP is a byte stream.** TCP does not send "messages", it sends a stream of bytes. Two `write()` calls may arrive as one chunk, or one may arrive split in two. So every message ends with `\n`, and the receiver splits on it. This is called **framing**. See the `buffer` logic in `tcpLane.js` and `echo-server/index.js`.

**3-way handshake.** `SYN → SYN-ACK → ACK`. TCP establishes a connection before any data flows. We measure the time from `net.connect()` until the `'connect'` event. UDP has no handshake.

**How do we detect UDP loss?** UDP reports nothing. Each packet gets a `seq` number and a `setTimeout(1000)`. If the echo arrives, the timer is cleared; if not, the packet is counted as lost.

**Reliable UDP (ARQ): how TCP achieves reliability.**
1. Number every message
2. Wait for an ACK (here, the echo is the ACK)
3. No ACK within the RTO (retransmission timeout)? Send it again
4. Adapt the RTO to the measured RTT (RFC 6298): `RTO = SRTT + 4·RTTVAR`
5. **Karn's algorithm:** never take an RTT sample from a retransmitted message, because we can't tell which copy the ACK belongs to
6. **Exponential backoff:** every retry doubles the RTO

Result: even at 25% loss, ~100% of messages are delivered, but latency spikes (yellow squares).

**Head-of-line blocking.** TCP preserves order. If message 5 is delayed, messages 6, 7 and 8 must wait for it. `tcpDelay()` in `link.js` models this with a FIFO queue, which is why TCP's p95 is higher when there is jitter.

**Jitter.** A smoothed measure of how much consecutive RTTs differ (RFC 3550): `J = J + (|D| − J) / 16`.

**Why doesn't the loss slider affect TCP?** An application cannot "lose" bytes inside a TCP stream. The OS kernel manages segments and retransmits lost ones by itself. To see real TCP loss, use `scripts/netem.sh` (Linux/WSL) or **clumsy** (Windows).

## 5. Demo script (2–3 minutes)

1. **Perfect LAN**: everything is green, ~0.2 ms. On a local network the protocols look identical.
2. Click **Bad Wi-Fi**: red squares appear in UDP, loss ~15%. UDP lost packets and told no one.
3. Show **Reliable UDP**: yellow squares, the retransmit counter grows, loss stays 0%. This is TCP's internal mechanism.
4. Click **Chaos**: UDP's "Reordered" counter grows. TCP keeps order, but its p95 rises.
5. Click **Explain**: the numbers are explained in plain language.
6. (Bonus) Run the echo server on a second laptop and measure real Wi-Fi.

## 6. Common questions

- **Why do video calls use UDP?** A late frame is useless. Showing the newest packet is better than waiting for an old one.
- **Why do banking and file transfer use TCP?** Not a single byte may be lost.
- **What is QUIC / HTTP/3?** A protocol built on UDP that implements TCP-like reliability itself. The Reliable UDP lane is a simplified version of the same idea.
- **What protocol does WebSocket run on?** TCP.

## 7. Ideas for extending the project

1. **Easy:** lower the UDP timeout from 1000 ms to 300 ms (`config.js`). What happens in Satellite mode, and why?
2. **Easy:** add a new preset, e.g. "Metro Wi-Fi" (`Controls.jsx`).
3. **Medium:** disable Karn's algorithm (`arqLane.js`, `if (entry.tries === 1)`). How does the RTO behave in Chaos mode?
4. **Medium:** count duplicate packets in the UDP lane.
5. **Hard:** add a throughput metric (bytes/second), computed in the backend and shown on the cards.
6. **Hard:** make the probe payload size adjustable from 64 B to 1400 B. Does latency change?
