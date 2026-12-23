// Usage: node scripts/patch-build-no-dedupe.mjs
//
// Experiment only. Edits the built server chunks so that "use cache" never
// joins a fill that another request started (it treats every invocation like
// a draft-mode one, which skips cross-request deduplication). Run it after
// `next build`. A new build undoes it.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Minified form in next 16.4.5 of
//   const skipCrossRequestDedupe = isPrivate && !process.env.__NEXT_DEV_SERVER || workStore.isDraftMode;
const pattern = /let ([\w$]+)=[\w$]+&&!0\|\|([\w$]+)\.isDraftMode;/g;

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (path.endsWith(".js")) files.push(path);
  }
};
walk(".next/server");

let patched = 0;
for (const file of files) {
  const source = readFileSync(file, "utf8");
  if (!source.includes("registering as cross-request invocation leader")) continue;
  const next = source.replace(pattern, (_, name) => `let ${name}=!0;`);
  // No match is fine only if an earlier run already patched this chunk.
  if (next === source && !/let [\w$]+=!0;try\{for\(;void 0===/.test(source)) {
    console.error(`Found the dedupe code but not the expected shape in ${file}`);
    process.exit(1);
  }
  writeFileSync(file, next);
  patched++;
}

if (patched === 0) {
  console.error("No built chunk deduplicates across requests. Run `next build` first.");
  process.exit(1);
}
console.log(`Patched ${patched} chunk(s)`);
