#!/usr/bin/env bash
# Publication check. Scans every file that would be published (tracked files plus untracked files that
# git does not ignore) for things that must not leave this machine:
#   home     local home paths (Windows, Git Bash, macOS and Linux forms)
#   user     the current OS user name      } read from the environment at runtime,
#   host     the current machine name      } never stored in this file
#   near     NEAR credential folders
#   secret   files named like secrets, passwords or keys; secret-like names assigned a literal value
#   hex      64 or more hex digits, which could be a private key or a seed
#   ed25519  ed25519 key strings
#   pem      BEGIN ... blocks (private keys, certificates)
#   token    GitHub tokens and credentials inside URLs
# Allowed: 0x hashes, outpoints and preimages in web/data/ and docs/ (public testnet data), compressed
# public keys (66 hex digits starting 02 or 03), "sha256:" checksums, and the public constants listed in
# tools/leakscan.allow.
# Prints file:line, the rule and a masked excerpt: never the user or machine name, never a whole key.
# Exit status: 0 clean, 1 findings, 2 not inside a git work tree.
# Usage: tools/leakscan.sh
set -u
root="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "leakscan: not inside a git work tree" >&2; exit 2; }
cd "$root" || exit 2

files=()
while IFS= read -r -d '' f; do
  [ -f "$f" ] && files+=("$f")
done < <(git ls-files -z --cached --others --exclude-standard)
[ ${#files[@]} -gt 0 ] || { echo "leakscan: no files"; exit 0; }

# --- names of this user and machine (lower case, unique, at least 3 characters, not generic words)
names() { tr '[:upper:]' '[:lower:]' | tr -d '\r' | awk 'length($0) >= 3' | grep -vxE 'root|user|users|admin|administrator|runner|ubuntu|localhost|home' | sort -u; }
users="$( { printf '%s\n' "${USER:-}" "${USERNAME:-}" "${LOGNAME:-}"; id -un 2>/dev/null; whoami 2>/dev/null; } | names)"
hosts="$( { printf '%s\n' "${HOSTNAME:-}" "${COMPUTERNAME:-}"; hostname 2>/dev/null; uname -n 2>/dev/null; } |
  awk '{ print; sub(/\..*/, ""); print }' | names)"

# mask: replace the user and machine names (any case) with <user>/<host>, and the folder name after any
# Users/ or home/ with <...>.
read -r -d '' MASK_AWK <<'AWK'
BEGIN { nu = split(ENVIRON["LS_USERS"], U, "\n"); nh = split(ENVIRON["LS_HOSTS"], H, "\n") }
function rep(s, name, ph,    out, i, lo, ln) {
  if (name == "") return s
  lo = tolower(s); ln = tolower(name); out = ""
  while ((i = index(lo, ln)) > 0) {
    out = out substr(s, 1, i - 1) ph
    s = substr(s, i + length(name)); lo = substr(lo, i + length(name))
  }
  return out s
}
{
  line = $0
  # Machine names first: they often contain the user name.
  for (k = 1; k <= nh; k++) line = rep(line, H[k], "<host>")
  for (k = 1; k <= nu; k++) line = rep(line, U[k], "<user>")
  out = ""
  while (match(line, /(Users|home)[\/\\]+[^\/\\ "'<>:]+/)) {
    seg = substr(line, RSTART, RLENGTH); p = seg; sub(/[^\/\\]+$/, "", p)
    out = out substr(line, 1, RSTART - 1) p "<...>"
    line = substr(line, RSTART + RLENGTH)
  }
  print out line
}
AWK
mask() { LS_USERS="$users" LS_HOSTS="$hosts" awk "$MASK_AWK"; }
short() { local v="$1"; if [ ${#v} -gt 12 ]; then printf '%s...(%d chars)' "${v:0:8}" ${#v}; else printf '%s' "$v"; fi; }

found=0
hit() { # <file> <line> <rule> <excerpt>
  found=$((found + 1))
  printf '%s:%s: [%s] %s\n' "$1" "$2" "$3" "$4" | mask | cut -c1-200
}
# grep_all <grep options and -e patterns...>: matches in all files as file:line:text, binary files skipped.
grep_all() { grep -I -H -n "$@" -- "${files[@]}" 2>/dev/null; }

# --- home paths (the character classes keep this file from matching itself)
while IFS= read -r l; do
  f="${l%%:*}"; r="${l#*:}"; n="${r%%:*}"; t="${r#*:}"
  hit "$f" "$n" home "$t"
done < <(grep_all -E -e '[A-Za-z]:[\/]+U[s]ers[\/]+[^\/[:space:]]|/U[s]ers/[A-Za-z0-9._-]|/h[o]me/[A-Za-z0-9._-]')

# --- user and machine names, in contents and in file paths
for kind in user host; do
  if [ "$kind" = user ]; then list="$users"; else list="$hosts"; fi
  [ -n "$list" ] || continue
  # Escaped -E patterns instead of -F: some grep builds (Git for Windows) crash on -i -F.
  pats=(); while IFS= read -r v; do [ -n "$v" ] && pats+=(-e "$(printf '%s' "$v" | sed 's/[][\.*^$+?(){}|/]/\\&/g')"); done <<< "$list"
  while IFS= read -r l; do
    f="${l%%:*}"; r="${l#*:}"; n="${r%%:*}"; t="${r#*:}"
    hit "$f" "$n" "$kind" "$t"
  done < <(grep_all -i -w -E "${pats[@]}")
  while IFS= read -r f; do hit "$f" 0 "$kind" "file path: $f"; done < <(printf '%s\n' "${files[@]}" | grep -i -w -E "${pats[@]}")
done

# --- NEAR credentials, ed25519 keys, BEGIN blocks, GitHub tokens
while IFS= read -r l; do
  f="${l%%:*}"; r="${l#*:}"; n="${r%%:*}"; t="${r#*:}"
  hit "$f" "$n" near "$t"
done < <(grep_all -i -E -e '\.near-[c]redentials')
while IFS= read -r l; do
  f="${l%%:*}"; r="${l#*:}"; n="${r%%:*}"; t="${r#*:}"
  case "$t" in
    -----B*) hit "$f" "$n" pem "$t" ;;
    [Ee][Dd]2*) hit "$f" "$n" ed25519 "$(short "$t")" ;;
    *) hit "$f" "$n" token "$(short "$t")" ;;
  esac
done < <(grep_all -o -E -e '-----B[E]GIN [A-Z0-9 ]+-----|[Ee][Dd]2551[9]:[A-Za-z0-9]*|gh[pousr]_[A-Za-z0-9]{36,}|github_[p]at_[A-Za-z0-9_]{22,}|https?://[^/[:space:]:@]+:[^/[:space:]@]+@')

# --- secrets: file names, and secret-like names assigned a literal value
while IFS= read -r f; do hit "$f" 0 secret "file name looks like a secret, a password or a key"; done < <(
  printf '%s\n' "${files[@]}" | grep -i -E '(^|/)[^/]*([s]ecret|passw(or)?d|credential)[^/]*(/|$)|\.(pass|pem|key|p12|pfx)$|(^|/)(key|id_rsa|id_ed25519|\.env(\..*)?)$')
while IFS= read -r l; do
  f="${l%%:*}"; r="${l#*:}"; n="${r%%:*}"; t="${r#*:}"
  v="$(printf '%s' "$t" | sed -E 's/^[^:=]*[:=][[:space:]]*["'\'']?//')"
  case "$f" in web/data/*|docs/*) case "$v" in 0x*) continue ;; esac ;; esac
  hit "$f" "$n" secret "$(short "$t")"
done < <(grep_all -o -i -E -e '([s]ecret|passw(or)?d|passphrase|api[_-]?key|private[_-]?key|access[_-]?token|auth[_-]?token)[A-Za-z0-9_]*["'\'']?[[:space:]]*[:=][[:space:]]*["'\'']?[A-Za-z0-9+/=_~-]{12,}')

# --- long hex
allow=""
[ -f tools/leakscan.allow ] && allow="$(sed -e 's/#.*//' -e 's/[[:space:]]//g' tools/leakscan.allow | grep -v '^$' | tr '[:upper:]' '[:lower:]')"
while IFS= read -r l; do
  f="${l%%:*}"; r="${l#*:}"; n="${r%%:*}"; m="${r#*:}"
  case "$m" in sha256:*) continue ;; esac              # a published checksum
  h="${m#0x}"
  case "$h" in 02*|03*) [ ${#h} -eq 66 ] && continue ;; esac   # compressed public key
  if [ "$h" != "$m" ]; then
    case "$f" in web/data/*|docs/*) continue ;; esac  # public testnet data
  fi
  if [ -n "$allow" ] && printf '%s\n' "$allow" | grep -qxF "$(printf '%s' "$m" | tr '[:upper:]' '[:lower:]')"; then continue; fi
  hit "$f" "$n" hex "$(short "$m")"
done < <(grep_all -o -E -e '(sha256:)?(0x)?[0-9a-fA-F]{64,}')

echo "leakscan: ${#files[@]} files, $found finding(s)"
[ "$found" -eq 0 ]
