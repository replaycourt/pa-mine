#!/usr/bin/env bash
# Start the three Pa-Mine lab nodes on CKB testnet (fnn v0.10.1):
#   buyer   RPC http://127.0.0.1:8227   P2P /ip4/127.0.0.1/tcp/8228   (the hub's demo wallet)
#   seller  RPC http://127.0.0.1:8237   P2P /ip4/127.0.0.1/tcp/8238
#   rider   RPC http://127.0.0.1:8247   P2P /ip4/127.0.0.1/tcp/8248
# Runs in the foreground: Ctrl+C here, or ./stop-nodes.sh from another terminal, stops all nodes.
# Each node uses nodes/<role>/config.yml if it exists, else config/<role>.yml; its data lives in nodes/<role>/.
# Logs: logs/<role>.log.
# Env:
#   FNN                     the fnn binary (default bin/fnn.exe or bin/fnn, see get-fnn.sh)
#   FIBER_LAB_NODES         roles to start (default "buyer seller rider")
#   RUST_LOG                fnn log level (default info)
#   FIBER_LAB_WRAPPER       optional command that wraps each fnn process, e.g. a resource limiter
#   FIBER_LAB_WRAPPER_ARGS  its arguments, put between the wrapper and the fnn command line (split on spaces)
set -u
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"

fnn="$(fnn_bin)" || exit 1
roles="${FIBER_LAB_NODES:-$ROLES_ALL}"
for role in $roles; do
  role_of "$role" >/dev/null || { echo "unknown role: $role" >&2; exit 2; }
  [ -f "$LAB/nodes/$role/ckb/key" ] || { echo "$role: no key in nodes/$role/ckb/key; run ./init.sh first" >&2; exit 1; }
  [ -s "$LAB/secrets/$role.pass" ] || { echo "$role: no password in secrets/$role.pass; run ./init.sh first" >&2; exit 1; }
done

mkdir -p "$LAB/logs"
pidfile="$LAB/logs/start-nodes.pid"
if [ -f "$pidfile" ] && kill -0 "$(cat "$pidfile")" 2>/dev/null; then
  echo "start-nodes.sh is already running (pid $(cat "$pidfile"))" >&2; exit 1
fi
echo $$ > "$pidfile"

wrap=()
if [ -n "${FIBER_LAB_WRAPPER:-}" ]; then
  wrap=("$FIBER_LAB_WRAPPER")
  set -f
  # shellcheck disable=SC2206
  [ -n "${FIBER_LAB_WRAPPER_ARGS:-}" ] && wrap+=($FIBER_LAB_WRAPPER_ARGS)
  set +f
fi

export RUST_LOG="${RUST_LOG:-info}"
export NO_COLOR="${NO_COLOR:-1}" # plain logs, no ANSI colour codes
pids=()
: > "$LAB/logs/nodes.pids"
for role in $roles; do
  dir="$LAB/nodes/$role"
  cfg="$dir/config.yml"; [ -f "$cfg" ] || cfg="$LAB/config/$role.yml"
  (
    cd "$dir" || exit 1
    FIBER_SECRET_KEY_PASSWORD="$(cat "$LAB/secrets/$role.pass")"
    export FIBER_SECRET_KEY_PASSWORD
    exec ${wrap[@]+"${wrap[@]}"} "$(native "$fnn")" -c "$(native "$cfg")" -d "$(native "$dir")"
  ) >>"$LAB/logs/$role.log" 2>&1 &
  pids+=($!)
  echo "$!" >> "$LAB/logs/nodes.pids"
  echo "started $role (pid $!), config ${cfg#"$LAB/"}, log logs/$role.log"
done

stop_all() {
  trap - INT TERM
  echo "stopping nodes ..."
  # Ctrl+C in this terminal reaches the nodes too: give them time to shut down on their own first.
  if [ "$1" = INT ]; then
    for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do [ -n "$(alive "${pids[@]}")" ] || break; sleep 1; done
  fi
  stop_pids "${pids[@]}"
  rm -f "$pidfile" "$LAB/logs/nodes.pids"
  echo "all nodes stopped"
  exit 0
}
trap 'stop_all INT' INT
trap 'stop_all TERM' TERM

# Wait until every node answers node_info (the first start also encrypts ckb/key: "secret key migration done").
i=0
for role in $roles; do
  url="$(rpc_url "$role")"
  until curl -s --max-time 2 --noproxy '*' -X POST -H 'Content-Type: application/json' \
      -d '{"jsonrpc":"2.0","id":1,"method":"node_info","params":[]}' "$url" 2>/dev/null | grep -q '"pubkey"'; do
    pid="${pids[$i]}"
    if [ -z "$(alive "$pid")" ]; then
      echo "$role exited during startup; last lines of logs/$role.log:" >&2
      tail -n 15 "$LAB/logs/$role.log" >&2
      break
    fi
    sleep 1
  done
  [ -n "$(alive "${pids[$i]}")" ] && echo "$role ready at $url"
  i=$((i + 1))
done
echo "nodes running; Ctrl+C or ./stop-nodes.sh stops them"

wait
rm -f "$pidfile" "$LAB/logs/nodes.pids"
echo "all node processes ended"
