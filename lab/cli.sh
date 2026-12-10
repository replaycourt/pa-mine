#!/usr/bin/env bash
# fnn-cli against a lab node.
# Usage: ./cli.sh <buyer|seller|rider|1|2|3> <fnn-cli args...>     e.g. ./cli.sh seller info
set -u
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"
[ $# -ge 1 ] || { echo "usage: ./cli.sh <buyer|seller|rider|1|2|3> <fnn-cli args...>" >&2; exit 2; }
role="$(role_of "$1")" || { echo "node must be buyer, seller, rider, 1, 2 or 3" >&2; exit 2; }
shift
cli="$(fnn_cli_bin)" || exit 1
# Git Bash would rewrite multiaddrs such as /ip4/... into Windows paths without this.
export MSYS_NO_PATHCONV=1
exec "$cli" --url "$(rpc_url "$role")" "$@"
