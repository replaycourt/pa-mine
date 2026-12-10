# Shared helpers for the lab scripts. Sourced by them, not run on its own.
# Works in Git Bash on Windows and in bash 3.2+ on Linux and macOS.

LAB="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROLES_ALL="buyer seller rider"
export NO_PROXY="127.0.0.1,localhost${NO_PROXY:+,$NO_PROXY}"

# Git Bash (MSYS) has cygpath; native Windows programs such as fnn.exe need Windows paths there.
if command -v cygpath >/dev/null 2>&1; then IS_WIN=1; else IS_WIN=0; fi
native() { if [ "$IS_WIN" = 1 ]; then cygpath -w "$1"; else printf '%s\n' "$1"; fi; }

# role_of <buyer|seller|rider|1|2|3|node1|node2|node3> prints the role name.
role_of() {
  case "$1" in
    1|node1|buyer) echo buyer ;;
    2|node2|seller) echo seller ;;
    3|node3|rider) echo rider ;;
    *) return 1 ;;
  esac
}

# rpc_url <role>: FIBER_<ROLE>_RPC if set (the same variables the hub reads), else the lab default.
rpc_url() {
  local var port
  var="FIBER_$(printf '%s' "$1" | tr '[:lower:]' '[:upper:]')_RPC"
  case "$1" in buyer) port=8227 ;; seller) port=8237 ;; rider) port=8247 ;; esac
  printf '%s\n' "${!var:-http://127.0.0.1:$port}"
}

# fnn_bin / fnn_cli_bin print the binary path: $FNN / $FNN_CLI, else bin/ (filled by get-fnn.sh).
find_bin() {
  local name="$1" override="$2" c
  if [ -n "$override" ]; then
    [ -x "$override" ] && { printf '%s\n' "$override"; return 0; }
    echo "$name not found or not executable: $override" >&2; return 1
  fi
  for c in "$LAB/bin/$name.exe" "$LAB/bin/$name"; do
    [ -x "$c" ] && { printf '%s\n' "$c"; return 0; }
  done
  echo "$name not found in $LAB/bin: run ./get-fnn.sh first, or point ${3} at the binary" >&2
  return 1
}
fnn_bin() { find_bin fnn "${FNN:-}" FNN; }
fnn_cli_bin() { find_bin fnn-cli "${FNN_CLI:-}" FNN_CLI; }

# alive <pid...> prints the pids that still run.
alive() { local p; for p in "$@"; do kill -0 "$p" 2>/dev/null && printf '%s ' "$p"; done; }

# stop_pids <pid...>: INT first (fnn shuts down cleanly on Ctrl+C), then TERM, then KILL, 15 s apart.
stop_pids() {
  local sig left i
  [ $# -gt 0 ] || return 0
  for sig in INT TERM KILL; do
    left="$(alive "$@")"
    [ -n "$left" ] || return 0
    # shellcheck disable=SC2086
    kill -s "$sig" $left 2>/dev/null
    for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
      [ -n "$(alive $left)" ] || return 0
      sleep 1
    done
  done
}
