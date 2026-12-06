#!/usr/bin/env bash
# Build a variant for hosts that do not serve .glb and run under a strict CSP (e.g. a Claude artifact):
# models become glTF JSON with meshopt decoded at build time (no WebAssembly), the CrazyGames SDK tag is dropped.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=${1:-dist-artifact}
VITE_ARTIFACT=1 npx vite build --outDir "$OUT" --emptyOutDir
for f in "$OUT"/models/*.glb; do node tools/glb2json.mjs "$f" "${f%.glb}.json" && rm "$f"; done
sed -i '/sdk.crazygames.com/d' "$OUT/index.html"
rm -f "$OUT"/assets/capture-*.js
