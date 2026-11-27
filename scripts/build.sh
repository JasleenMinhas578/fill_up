#!/usr/bin/env bash
# Builds the zip that people install and that is uploaded to the Chrome Web Store.
# Usage: bash scripts/build.sh    ->  dist/fillup-<version>.zip
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p "require('./manifest.json').version")

missing=0
for f in lib/web-llm/index.js lib/models/Qwen3-0.6B-q4f16_1_cs1k-webgpu.wasm lib/models/Qwen3-0.6B-q4f32_1_cs1k-webgpu.wasm; do
  if [ ! -f "$f" ]; then echo "Missing $f (see \"Setting up the AI model\" in the README)"; missing=1; fi
done
[ "$missing" = 0 ] || exit 1

# Only what the extension needs at run time: no tests, docs or developer files.
rm -rf dist && mkdir -p dist/fillup
cp -R manifest.json background.js offscreen.html offscreen.js options.html options.js options.css LICENSE \
  content lib icons practice dist/fillup/
find dist/fillup -name '.DS_Store' -delete
(cd dist/fillup && zip -qr "../fillup-$version.zip" .)
echo "Built dist/fillup-$version.zip"
