// Usage: node scripts/diff-rows.mjs <a.rsc> <b.rsc>
// Splits two Flight payloads into rows and prints the rows around the first
// position where they differ, plus whether both hold the same rows in any order.
import { readFileSync } from "node:fs";

const rows = (file) => {
  const text = readFileSync(file, "latin1");
  const out = [];
  let i = 0;
  while (i < text.length) {
    const colon = text.indexOf(":", i);
    const id = text.slice(i, colon);
    if (text[colon + 1] === "T") {
      const comma = text.indexOf(",", colon);
      const length = parseInt(text.slice(colon + 2, comma), 16);
      out.push(`${id}:T${text.slice(comma + 1, comma + 1 + length)}`);
      i = comma + 1 + length;
    } else {
      const newline = text.indexOf("\n", colon);
      out.push(text.slice(i, newline));
      i = newline + 1;
    }
  }
  return out;
};

const [a, b] = process.argv.slice(2, 4).map(rows);
const body = (row) => row.slice(row.indexOf(":") + 1);
const sorted = (list) => list.map(body).sort().join("\n");
console.log(`rows: ${a.length} and ${b.length}`);
console.log(`same row contents ignoring order and IDs: ${sorted(a) === sorted(b)}`);
const first = a.findIndex((row, k) => row !== b[k]);
if (first === -1) {
  console.log("identical");
} else {
  console.log(`first difference at row ${first}`);
  for (let k = first; k < Math.min(first + 4, a.length); k++) {
    console.log(`  A ${a[k].slice(0, 90).replace(/\n/g, "\\n")}`);
    console.log(`  B ${b[k].slice(0, 90).replace(/\n/g, "\\n")}`);
  }
}
