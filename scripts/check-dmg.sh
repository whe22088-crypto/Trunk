#!/bin/bash
# Verify a read-only mount against the signed bundle used to create it.
set -euo pipefail
cd "$(dirname "$0")/.."
image=${1:?Missing disk image}
app=build/Trunk.app
/usr/bin/hdiutil verify "$image" -quiet
mountpoint=$(mktemp -d "$PWD/build/check.XXXXXX")
mounted=0
cleanup() {
  if [[ "$mounted" == 1 ]]; then
    /usr/bin/hdiutil detach "$mountpoint" -quiet || { echo "Detach failed: $mountpoint" >&2; exit 1; }
  fi
  rmdir "$mountpoint"
}
trap cleanup EXIT
/usr/bin/hdiutil attach "$image" -readonly -nobrowse -noautoopen -mountpoint "$mountpoint" -quiet
mounted=1
test -L "$mountpoint/Applications"
test "$(readlink "$mountpoint/Applications")" = /Applications
test -x "$mountpoint/Trunk.app/Contents/MacOS/Trunk"
/usr/bin/codesign --verify --deep --strict "$mountpoint/Trunk.app"
diff -qr "$app" "$mountpoint/Trunk.app"
echo "DMG verified: identical signed Trunk.app and Applications -> /Applications"
