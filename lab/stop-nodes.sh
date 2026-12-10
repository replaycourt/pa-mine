#!/usr/bin/env bash
# Stop the lab nodes started by start-nodes.sh. Ctrl+C in the start-nodes.sh terminal does the same.
# 1) ends start-nodes.sh, which stops its nodes (INT, then TERM, then KILL),
# 2) stops node processes from logs/nodes.pids whose start shell is gone,
# 3) last resort: force-stops any fnn process that still runs from this lab's binary.
# On Windows a node stopped by a signal from outside its console ends at once; with open channels
# prefer Ctrl+C in the start-nodes.sh terminal.
set -u
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"

pidfile="$LAB/logs/start-nodes.pid"
if [ -f "$pidfile" ]; then
  pid="$(cat "$pidfile")"
  if kill -0 "$pid" 2>/dev/null; then
    kill -TERM "$pid" && echo "asked start-nodes.sh (pid $pid) to stop the nodes"
    for _ in $(seq 1 60); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
  fi
  rm -f "$pidfile"
fi

if [ -f "$LAB/logs/nodes.pids" ]; then
  # shellcheck disable=SC2046
  left="$(alive $(cat "$LAB/logs/nodes.pids"))"
  if [ -n "$left" ]; then
    echo "stopping leftover node processes: $left"
    # shellcheck disable=SC2086
    stop_pids $left
  fi
  rm -f "$LAB/logs/nodes.pids"
fi

fnn="$(fnn_bin 2>/dev/null)" || { echo "done"; exit 0; }
bindir="$(dirname "$fnn")"
if [ "$IS_WIN" = 1 ]; then
  b="$(cygpath -w "$bindir")"
  ps_filter="\$b='$b\\'; \$p = @(Get-CimInstance Win32_Process -Filter \"Name='fnn.exe'\" | Where-Object { \$_.ExecutablePath -and \$_.ExecutablePath.StartsWith(\$b, [StringComparison]::OrdinalIgnoreCase) });"
  powershell -NoProfile -Command "$ps_filter \$p | ForEach-Object { Write-Output ('force-stopping leftover fnn.exe pid ' + \$_.ProcessId); Stop-Process -Id \$_.ProcessId -Force }" | tr -d '\r'
else
  left=""
  for p in $(pgrep -x fnn 2>/dev/null); do
    exe="$(readlink "/proc/$p/exe" 2>/dev/null || ps -o comm= -p "$p" 2>/dev/null)"
    case "$exe" in "$bindir"/*) left="$left $p" ;; esac
  done
  if [ -n "$left" ]; then
    echo "stopping leftover fnn processes:$left"
    # shellcheck disable=SC2086
    stop_pids $left
  fi
fi
echo "done"
