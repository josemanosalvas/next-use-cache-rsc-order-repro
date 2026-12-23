# `"use cache"` shared across concurrent requests changes the prerendered RSC row order

When pages that share a `"use cache"` component regenerate at the same time, a page's stored `_full.segment.rsc` holds the same rows as when it regenerates alone, but in a different order. The content is identical. Anything that compares ISR output byte for byte, such as Vercel [skipping writes of unchanged files](https://vercel.com/docs/incremental-static-regeneration/limits-and-pricing#optimizing-isr-reads-and-writes), then treats every such regeneration as a change.

Reproduced with `next` 16.4.5, 16.5.0 and 16.6.0-canary.2, `react` 19.3.1, `cacheComponents: true` and `partialPrefetching: true`, on `next start` (Node 26, macOS).

## The app

[`app/p/[id]/page.tsx`](app/p/[id]/page.tsx) renders ten pages, `/p/0` to `/p/9`. Each page has:

- `Header` and `Footer`: `"use cache"` components shared by every page, which take about 300 ms to fill and render a tree of nested async server components
- `Login`: reads `cookies()` inside `Suspense`
- `Content`: a per-page `"use cache"` component

## Run it

```sh
npm install
npm run build
RUNS=12 npm run repro               # RUNS defaults to 10
NO_DEDUPE=1 RUNS=12 npm run repro   # same, with cross-request deduplication patched out of the build
```

`npm run repro` starts `next start` on port 3457. It forces on-demand regenerations of `/p/0` with `x-prerender-revalidate`, first alone, then while `/p/1` to `/p/9` regenerate concurrently. After each run it hashes the stored `.next/server/**/p/0.segments/_full.segment.rsc`. The copies stay in `runs/<label>/<n>/` for comparison:

```sh
node scripts/diff-rows.mjs runs/alone/1/segments/_full.segment.rsc runs/concurrent/2/segments/_full.segment.rsc
```

The repo pins `next` 16.4.5. To test another version, run `npm install next@16.5.0` or `npm install next@16.6.0-canary.2`, then build and run again.

## Result

12 runs each. Hashes are the first 12 characters of the SHA-1. Every build has its own build ID, so hashes only compare within one row.

| next | Alone | Concurrent | Concurrent, cross-request deduplication removed |
| --- | --- | --- | --- |
| 16.4.5 | 12 × `2ca0bfba4da7` | 11 × `7c84c2004dad`, 1 × `2ca0bfba4da7` | 12 × `2ca0bfba4da7` |
| 16.5.0 | 12 × `fb63936aa169` | 9 × `cc89d8327939`, 3 × `fb63936aa169` | 12 × `fb63936aa169` |
| 16.6.0-canary.2 | 12 × `9d710cd92643` | 11 × `f296f6aae1c0`, 1 × `9d710cd92643` | 12 × `9d710cd92643` |

The alone and concurrent outputs hold the same 247 rows. On 16.6.0-canary.2 they first differ at row 30:

```
alone        1f:T.header-0{display:block}…   then 1b (header), then 1d (main)
concurrent   1d:["$","main",…]                then 1f, then 1b
```

The `_tree` and `__PAGE__` segment files stayed identical in every run.

## What seems to cause it

With `NEXT_PRIVATE_DEBUG_CACHE=1`, the concurrent runs log `joining pending cross-request invocation` and `Resume Data Cache entry saved by joiner`. A request that fills an entry itself saves it to its Resume Data Cache through `saveToResumeDataCache`, which replays the collected chunks. A request that joins another request's fill saves `sharedCacheEntry.fork()` instead, a tee of the shared stream (`saveSharedCacheEntryToResumeDataCache` in `next/dist/server/use-cache/use-cache-wrapper.js`). The final prerender then replays the shared entries differently depending on whether this request filled or joined each one. React Flight writes rows in the order they complete, so the row order changes.

`scripts/patch-build-no-dedupe.mjs` is an experiment, not a fix. It edits the built server chunk so that `"use cache"` never joins another request's fill. With it, concurrent regenerations produce exactly the output of a regeneration alone, in all three versions. The patch stays in `.next` until the next `npm run build`, so rebuild before you run the plain repro again.

## Expected

A prerender whose caches are all filled should produce the same bytes no matter how many other requests share those cache entries, or whether this request filled them itself or joined another request's fill.
