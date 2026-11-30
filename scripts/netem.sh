#!/usr/bin/env bash
# Real, kernel-level packet loss/delay on Linux or WSL2 using netem.
# Unlike the in-app simulator, this affects REAL TCP too: watch the TCP
# latency line jump as the kernel retransmits lost segments.
#
#   sudo ./scripts/netem.sh on 10 50   # 10% loss, 50 ms delay on loopback
#   sudo ./scripts/netem.sh off
#
# Use the interface your echo traffic goes through (lo for localhost).
IFACE=${IFACE:-lo}
case "$1" in
  on)
    LOSS=${2:-10}; DELAY=${3:-50}
    tc qdisc replace dev "$IFACE" root netem loss "${LOSS}%" delay "${DELAY}ms"
    echo "netem ON on $IFACE: ${LOSS}% loss, ${DELAY} ms delay"
    ;;
  off)
    tc qdisc del dev "$IFACE" root 2>/dev/null
    echo "netem OFF on $IFACE"
    ;;
  *)
    echo "usage: sudo $0 on <loss%> <delay_ms> | off"; exit 1;;
esac
