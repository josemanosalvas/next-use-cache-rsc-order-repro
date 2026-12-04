#!/usr/bin/env bash
# Usage: npm run repro               (after npm install and npm run build)
#        NO_DEDUPE=1 npm run repro   (same, with cross-request "use cache"
#                                     deduplication patched out of the build)
#
# Starts `next start`, regenerates /p/0 alone and then while /p/1 to /p/9
# regenerate concurrently, and prints how often each distinct
# _full.segment.rsc occurred. RUNS sets the number of runs (default 10).
set -euo pipefail
cd "$(dirname "$0")/.."

port=${PORT:-3457}
runs=${RUNS:-10}
suffix=""

if [ "${NO_DEDUPE:-}" = "1" ]; then
  node scripts/patch-build-no-dedupe.mjs
  suffix="-no-dedupe"
fi

npx next start --port "$port" > "runs-server.log" 2>&1 &
server=$!
trap 'kill $server 2>/dev/null || true' EXIT
until curl -s -o /dev/null --noproxy '*' "http://localhost:$port/p/0"; do sleep 0.3; done

concurrent=()
for i in $(seq 1 9); do concurrent+=("/p/$i"); done

PORT=$port bash scripts/regen.sh "alone$suffix" "$runs" /p/0
PORT=$port bash scripts/regen.sh "concurrent$suffix" "$runs" /p/0 "${concurrent[@]}"
