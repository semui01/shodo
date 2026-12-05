#!/usr/bin/env bash
# Rebuilds vendor/anthropic-sdk.js: the Anthropic TypeScript SDK bundled as one browser ES module.
# Usage: tools/vendor-sdk.sh [version]   (default 1.12.0)
set -euo pipefail
VERSION="${1:-1.12.0}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "@anthropic-ai/sdk@$VERSION" esbuild@0.25.10
printf "export { default } from '@anthropic-ai/sdk';\n" > entry.mjs
npx esbuild entry.mjs --bundle --format=esm --platform=browser --target=es2020 --minify --legal-comments=eof --outfile="$ROOT/vendor/anthropic-sdk.js"
cp node_modules/@anthropic-ai/sdk/LICENSE "$ROOT/vendor/ANTHROPIC-SDK-LICENSE.txt"
echo "Built vendor/anthropic-sdk.js from @anthropic-ai/sdk@$VERSION"
