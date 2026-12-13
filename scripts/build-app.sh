#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build
stage=$(mktemp -d build/stage.XXXXXX)
trap 'rm -rf "$stage"' EXIT
app="$stage/Trunk.app"
contents="$app/Contents"
mkdir -p "$contents"/{MacOS,Resources}
plutil -lint Sources/Info.plist
cp Sources/Info.plist "$contents/"
cp assets/AppIcon.icns "$contents/Resources/"
cp -R Web "$contents/Resources/"
/usr/bin/swiftc -swift-version 6 -O -target arm64-apple-macosx13.0 Sources/*.swift -o "$contents/MacOS/Trunk"
identity="${DEVELOPER_ID_APPLICATION:--}"
flags=(--force --sign "$identity")
if [[ "$identity" != "-" ]]; then
  flags+=(--timestamp --options runtime)
fi
/usr/bin/codesign "${flags[@]}" "$app"
/usr/bin/codesign --verify --strict --deep "$app"
# NOTARY_PROFILE is reserved for notarization at distribution time.
rm -rf build/Trunk.app
mv "$app" build/Trunk.app
echo "Built build/Trunk.app"
