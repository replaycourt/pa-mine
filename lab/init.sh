#!/usr/bin/env bash
# Create a CKB wallet key and a key password for each lab node. Never overwrites, never prints a secret.
#   nodes/<role>/ckb/key   random secp256k1 key, 64 hex chars; fnn encrypts it in place on its first start
#   secrets/<role>.pass    the FIBER_SECRET_KEY_PASSWORD that start-nodes.sh passes to that node
# Both are git-ignored. Back them up together: the key cannot be decrypted without its password.
# Testnet only: never send mainnet funds to these keys.
# Env: FIBER_LAB_NODES (subset of roles, default "buyer seller rider").
set -eu
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"
umask 077
mkdir -p "$LAB/secrets"
for role in ${FIBER_LAB_NODES:-$ROLES_ALL}; do
  role_of "$role" >/dev/null || { echo "unknown role: $role" >&2; exit 2; }
  mkdir -p "$LAB/nodes/$role/ckb"
  key="$LAB/nodes/$role/ckb/key"
  pass="$LAB/secrets/$role.pass"
  if [ -e "$key" ]; then echo "$role: key exists, kept (nodes/$role/ckb/key)"
  else node "$(native "$LAB/tools/gen-key.mjs")" "$(native "$key")" >/dev/null && echo "$role: new key in nodes/$role/ckb/key"; fi
  if [ -s "$pass" ]; then echo "$role: password exists, kept (secrets/$role.pass)"
  else
    node -e 'process.stdout.write(require("node:crypto").randomBytes(24).toString("base64url"))' > "$pass"
    echo "$role: new password in secrets/$role.pass"
  fi
done
echo "next: ./start-nodes.sh (in its own terminal), then node tools/status.mjs for the addresses to fund"
