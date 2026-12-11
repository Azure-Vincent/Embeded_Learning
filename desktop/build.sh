#!/usr/bin/env bash
# Builds the small standalone launchers into dist/: a local web server with the course embedded, which opens
# the default browser. Needs Node (run `npm install` once) and Go 1.22 or newer; cross-compiles from any platform.
# The full desktop application is built separately with Electron Forge: `npm run make`.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$here")"
site="$here/site"
mkdir -p "$repo/dist"
# refresh the embedded copy of the web app from a fresh Vite build
(cd "$repo" && npm run build:web)
rm -rf "$site"
cp -R "$repo/build/web" "$site"

cd "$here"
build() { # os arch output
  GOOS="$1" GOARCH="$2" CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o "$repo/dist/$3" .
  echo "built dist/$3"
}
build linux   amd64 mitre-prep-tool-linux-x86_64
build linux   arm64 mitre-prep-tool-linux-arm64
build windows amd64 mitre-prep-tool-windows-x86_64.exe
build windows arm64 mitre-prep-tool-windows-arm64.exe
