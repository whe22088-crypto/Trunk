#!/bin/bash
# Local integration check. Requires the real vault, a built app and a matching DMG.
set -euo pipefail
cd "$(dirname "$0")/.."
node_bin="$HOME/.local/bin/node"
if [[ ! -x "$node_bin" ]]; then node_bin=$(command -v node); fi
vault="$HOME/Library/Mobile Documents/iCloud~md~obsidian/Documents/手记"
app=build/Trunk.app
exe="$app/Contents/MacOS/Trunk"
version=$(plutil -extract CFBundleShortVersionString raw Sources/Info.plist)
name="Trunk-v${version}-arm64.dmg"
fingerprint() {
  "$node_bin" - "$vault" <<'NODE'
const fs=require('node:fs'),root=process.argv[2],hash=require('node:crypto').createHash('sha256')
let count=0
for(const p of fs.readdirSync(root,{recursive:true}).sort()) {
  const f=fs.lstatSync(root+'/'+p,{bigint:true})
  if(!f.isFile()) continue
  count++
  hash.update(JSON.stringify([p,String(f.mtimeNs),String(f.size)]))
}
if(count===0) throw Error('Vault is empty')
console.log(count,hash.digest('hex'))
NODE
}
before=$(fingerprint)
echo "Vault before: $before"
finish() {
  local status=$?
  local after
  after=$(fingerprint) || exit 1
  echo "Vault after:  $after"
  if [[ "$before" != "$after" ]]; then echo 'Vault metadata changed' >&2; exit 1; fi
  if [[ "$status" == 0 ]]; then echo 'All checks passed'; fi
  exit "$status"
}
trap finish EXIT
test -x "$exe"
/usr/bin/codesign --verify --strict --deep --verbose=2 "$app"
/usr/bin/lipo -verify_arch arm64 "$exe"
cmp Sources/Info.plist "$app/Contents/Info.plist"
cmp assets/AppIcon.icns "$app/Contents/Resources/AppIcon.icns"
cmp Web/style.css "$app/Contents/Resources/Web/style.css"
for icon in AppIcon-1024.png logo-mark.svg; do cmp "assets/$icon" "docs/assets/$icon"; done
/usr/bin/swiftc -swift-version 6 Sources/Workspace.swift Sources/Vault.swift Tests/Probe.swift -o build/probe
"$node_bin" Tests/desk.mjs
scan=$("$exe" --scan)
echo "$scan"
headLine=${scan%%$'\n'*}
if [[ ! "$headLine" =~ ^notes=([0-9]+)[[:space:]]themes=5$ ]] || (( BASH_REMATCH[1] <= 450 )); then
  echo 'Expected >450 real notes and five themes' >&2
  exit 1
fi
test "$(printf '%s\n' "$scan" | grep -c ' signalDays=')" -eq 5
(cd dist && shasum -a 256 "$name" | cmp - "$name.sha256")
scripts/check-dmg.sh "dist/$name"
