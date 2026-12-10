#!/usr/bin/env bash
# Raw JSON-RPC call to a lab node.
# Usage: ./rpc.sh <buyer|seller|rider|1|2|3> <method> ['<params object JSON>']
#   ./rpc.sh seller node_info
#   ./rpc.sh seller get_invoice '{"payment_hash":"0x…"}'
set -u
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"
[ $# -ge 2 ] || { echo "usage: ./rpc.sh <buyer|seller|rider|1|2|3> <method> ['<params JSON>']" >&2; exit 2; }
role="$(role_of "$1")" || { echo "node must be buyer, seller, rider, 1, 2 or 3" >&2; exit 2; }
m="$2"; p="${3:-}"
if [ -n "$p" ]; then params="[$p]"; else params="[]"; fi
curl -s --noproxy '*' -X POST -H 'Content-Type: application/json' \
  -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$m\",\"params\":$params}" "$(rpc_url "$role")"
echo
