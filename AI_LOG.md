# AI development log

How Agentic AI was used to build NetPulse. Each entry records what I asked, what the AI did, what I checked or changed myself, and what I learned.

> **Note to self:** keep adding entries as you work. Be honest: the goal is to show that you understand and own the code, not that AI did nothing.

---

## Session 1: Idea and architecture

- **Asked:** analyze the assignment and suggest project ideas that use TCP/UDP.
- **AI suggested:** 4 ideas (network monitor, LAN file sharing, multiplayer game, IoT telemetry). I picked the network monitor because it fits my frontend/dashboard skills.
- **Key insight from discussion:** browsers can't open raw TCP/UDP sockets, so the backend must do the networking and stream results over WebSocket. Also, free hosts (Vercel/Render) don't accept inbound UDP.

## Session 2: First full version (agent-generated)

- **Asked:** build the full project.
- **AI agent did:** wrote the echo server, three probe lanes (TCP, UDP, reliable UDP with ARQ), network simulator, stats, WebSocket backend, React dashboard, an automated smoke test, and took a screenshot to verify the UI.
- **Verified by running:** `npm test`: under 25% simulated loss, UDP lost ~25%, reliable UDP retransmitted and delivered 100%, TCP stayed at 0% loss.
- **Design decision discussed:** the app can't drop packets inside a real TCP stream (the kernel retransmits), so loss is simulated only on UDP lanes and `scripts/netem.sh` is provided for real kernel-level loss.

## Session 3: My own changes

<!-- Fill this in. Example:
- Changed: ...
- Why: ...
- What broke / how I fixed it: ...
- What I learned: ...
-->

## What I learned

<!-- Fill in at the end: TCP framing, handshake, ARQ/RTO, head-of-line blocking, ... -->
