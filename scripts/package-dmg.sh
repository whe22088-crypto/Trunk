#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
scripts/build-app.sh
version=$(plutil -extract CFBundleShortVersionString raw build/Trunk.app/Contents/Info.plist)
name="Trunk-v${version}-arm64.dmg"
mkdir -p dist
stage=$(mktemp -d "$PWD/build/dmg.XXXXXX")
trap 'rm -rf "$stage"' EXIT
mkdir "$stage/root"
ditto build/Trunk.app "$stage/root/Trunk.app"
ln -s /Applications "$stage/root/Applications"
/usr/bin/hdiutil create -quiet -volname Trunk -fs HFS+ -format UDZO -srcfolder "$stage/root" "$stage/$name"
scripts/check-dmg.sh "$stage/$name"
(cd "$stage" && shasum -a 256 "$name" > "$name.sha256")
mv "$stage/$name" "$stage/$name.sha256" dist/
echo "Created dist/$name"
cat "dist/$name.sha256"
