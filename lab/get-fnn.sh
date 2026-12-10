#!/usr/bin/env bash
# Download fnn v0.10.1 from the official GitHub release, verify its sha256 and install fnn and fnn-cli into bin/.
#   ./get-fnn.sh                      download the archive for this platform into dl/, verify, install
#   ./get-fnn.sh <archive.tar.gz>     verify and install an archive you downloaded yourself
# The expected digests are the ones GitHub shows for each asset on the release page:
#   https://github.com/nervosnetwork/fiber/releases/tag/v0.10.1
set -eu
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"

VERSION=v0.10.1
case "$(uname -s)-$(uname -m)" in
  MINGW*-x86_64|MSYS*-x86_64|CYGWIN*-x86_64) platform=x86_64-windows ;;
  Linux-x86_64) platform=x86_64-linux-portable ;;
  Linux-aarch64|Linux-arm64) platform=aarch64-linux-portable ;;
  Darwin-arm64) platform=aarch64-darwin-portable ;;
  Darwin-x86_64) platform=x86_64-darwin-portable ;;
  *) echo "no fnn $VERSION release asset for $(uname -s) $(uname -m); build fnn from source and set FNN" >&2; exit 1 ;;
esac
asset="fnn_${VERSION}-${platform}.tar.gz"
case "$asset" in
  fnn_v0.10.1-x86_64-windows.tar.gz)         expected=sha256:d4830db4d73e398d20531a512590f1231c694e4d9d42e3fe882bfd0acb5241ac ;;
  fnn_v0.10.1-x86_64-linux-portable.tar.gz)  expected=sha256:a60206ba5f7056ba939cb889c9468f9892f9279c4e735ff3cdd555a692586bd7 ;;
  fnn_v0.10.1-aarch64-linux-portable.tar.gz) expected=sha256:015241859f52abfd3d3c3debb4081f879b97fca73700ec007488c1468e34e06b ;;
  fnn_v0.10.1-aarch64-darwin-portable.tar.gz) expected=sha256:8562ae74db9182412f1bc5032f490a061b63aae22d9ce9038d0bfed340f518c8 ;;
  fnn_v0.10.1-x86_64-darwin-portable.tar.gz) expected=sha256:cf61e8023aca89d19b02a4a5d8faf328715501c9076a9cde7322c8402bf05be2 ;;
esac
url="https://github.com/nervosnetwork/fiber/releases/download/$VERSION/$asset"

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1
  elif command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1
  else openssl dgst -sha256 "$1" | sed 's/.*= *//'; fi
}

mkdir -p "$LAB/dl"
if [ $# -ge 1 ]; then
  archive="$1"
  [ "$IS_WIN" = 1 ] && archive="$(cygpath -u "$archive")"   # tar reads "C:" as a remote host
  [ -f "$archive" ] || { echo "no such file: $1" >&2; exit 1; }
else
  archive="$LAB/dl/$asset"
  if [ ! -f "$archive" ]; then
    echo "downloading $url"
    curl -fL --retry 3 -o "$archive.part" "$url"
    mv "$archive.part" "$archive"
  fi
fi

actual="sha256:$(sha256_of "$archive")"
echo "expected $expected"
echo "actual   $actual"
if [ "$actual" != "$expected" ]; then
  echo "checksum mismatch: delete $archive and download it again" >&2
  exit 1
fi

x="$LAB/dl/fnn-$VERSION-$platform"
rm -rf "$x"
mkdir -p "$x" "$LAB/bin"
tar -xzf "$archive" -C "$x"
ext=""; [ "$platform" = x86_64-windows ] && ext=".exe"
for name in fnn fnn-cli; do
  src="$(find "$x" -type f -name "$name$ext" | head -n 1)"
  [ -n "$src" ] || { echo "$name$ext not found in $asset" >&2; exit 1; }
  cp "$src" "$LAB/bin/$name$ext"
  chmod +x "$LAB/bin/$name$ext"
done
echo "installed: $("$LAB/bin/fnn$ext" --version)"
echo "installed: $("$LAB/bin/fnn-cli$ext" --version)"
