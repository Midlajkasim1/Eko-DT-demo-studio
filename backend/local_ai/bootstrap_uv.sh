#!/bin/sh
# Makes sure the pinned uv is in Eko-DT's tools folder and prints its path (stdout: that one line; messages go to stderr).
# uv is the only thing the launcher downloads itself: an archive, never an install script, and it is REFUSED unless its SHA-256 equals the value pinned in uv-pins.txt.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
pins="${1:-$here/uv-pins.txt}"
say() { echo "[Eko-DT] $*" >&2; }
case "$(uname -s)" in
  Darwin) os=macos; data="${EKO_DT_DATA:-$HOME/Library/Application Support/EKO-DT}";;
  Linux)  os=linux; data="${EKO_DT_DATA:-${XDG_DATA_HOME:-$HOME/.local/share}/EKO-DT}";;
  *) say "This operating system is not supported."; exit 1;;
esac
case "$(uname -m)" in
  x86_64|amd64) arch=x86_64;;
  arm64|aarch64) arch=arm64;;
  *) say "This CPU type is not supported."; exit 1;;
esac
# an Intel build of the shell on an Apple Silicon Mac (Rosetta) still gets the native uv
if [ "$os" = macos ] && [ "$arch" = x86_64 ] && [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)" = 1 ]; then arch=arm64; fi
version=""; sha=""; url=""
while read -r a b c; do
  case "$a" in
    ''|'#'*) ;;
    version) version="$b";;
    "$os-$arch") sha="$b"; url="$c";;
  esac
done < "$pins"
[ -n "$sha" ] && [ -n "$url" ] || { say "uv-pins.txt has no entry for $os-$arch."; exit 1; }
case "$url" in https://*) ;; *) say "Only https downloads are allowed."; exit 1;; esac
tools="$data/tools"
uv="$tools/uv"
mkdir -p "$tools"
if [ -x "$uv" ] && [ -f "$tools/uv.pin" ] && [ "$(cat "$tools/uv.pin")" = "$version $sha" ]; then printf '%s\n' "$uv"; exit 0; fi
say "Downloading uv $version (the Python installer Eko-DT uses)..."
archive="$tools/uv-download.tar.gz"
if command -v curl >/dev/null 2>&1; then curl -fsSL "$url" -o "$archive" || { rm -f "$archive"; say "uv could not be downloaded. Check the internet connection and the proxy settings, then start Eko-DT again."; exit 1; }
elif command -v wget >/dev/null 2>&1; then wget -q -O "$archive" "$url" || { rm -f "$archive"; say "uv could not be downloaded. Check the internet connection and the proxy settings, then start Eko-DT again."; exit 1; }
else say "Neither curl nor wget is available to download uv."; exit 1; fi
if command -v sha256sum >/dev/null 2>&1; then got=$(sha256sum "$archive" | cut -d' ' -f1); else got=$(shasum -a 256 "$archive" | cut -d' ' -f1); fi
if [ "$got" != "$sha" ]; then rm -f "$archive"; say "The downloaded uv does not match its pinned checksum, so it was deleted and not used. Nothing was installed."; exit 1; fi
tmp="$tools/uv-unpack"
rm -rf "$tmp"; mkdir -p "$tmp"
tar -xzf "$archive" -C "$tmp"
found=$(find "$tmp" -type f -name uv | head -n 1)
[ -n "$found" ] || { say "The uv archive does not contain uv."; exit 1; }
cp "$found" "$uv"; chmod 755 "$uv"
rm -rf "$tmp" "$archive"
printf '%s\n' "$version $sha" > "$tools/uv.pin"
printf '%s\n' "$uv"
