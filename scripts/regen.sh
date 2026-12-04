#!/usr/bin/env bash
# Usage: scripts/regen.sh <label> <runs> <route> [concurrent routes...]
#
# Forces <runs> on-demand ISR regenerations of <route> on the running server
# (PORT, default 3457). Before each one it starts regenerations of the
# concurrent routes in parallel. After each run it copies the stored segment
# files to runs/<label>/<n>/. Prints how often each distinct _full.segment.rsc
# occurred.
set -euo pipefail
cd "$(dirname "$0")/.."

label=$1
runs=$2
route=$3
shift 3
port=${PORT:-3457}
base_url="http://localhost:$port"
preview_id=$(node -p "require('./.next/prerender-manifest.json').preview.previewModeId")
out=runs/$label
rm -rf "$out"
mkdir -p "$out"

regenerate() {
  curl -s -o /dev/null --noproxy '*' -H "x-prerender-revalidate: $preview_id" "$base_url$1"
}

for i in $(seq 1 "$runs"); do
  pids=()
  for other in "$@"; do
    regenerate "$other" &
    pids+=($!)
  done
  regenerate "$route"
  if [ ${#pids[@]} -gt 0 ]; then wait "${pids[@]}" || true; fi
  sleep 0.5
  html=$(find .next/server -path "*$route.html" -print0 | xargs -0 ls -t | head -1)
  mkdir -p "$out/$i"
  cp -R "${html%.html}.segments" "$out/$i/segments"
done

echo "$label: _full.segment.rsc over $runs runs"
shasum "$out"/*/segments/_full.segment.rsc | awk '{print substr($1, 1, 12)}' | sort | uniq -c
