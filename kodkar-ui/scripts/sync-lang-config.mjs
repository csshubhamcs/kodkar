// Copies kodkar-lang-config.json from the backend resources into the frontend.
// Skips the write when content is unchanged so Next.js / Turbopack doesn't see a
// new mtime and trigger an unnecessary rebuild during dev.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, "../../kodkar-dsl/src/main/resources/kodkar-lang-config.json");
const destDir = resolve(here, "../lib/generated");
const dest = resolve(destDir, "kodkar-lang-config.json");

if (!existsSync(source)) {
  // Backend source isn't part of the frontend Docker build context — fall back to the
  // committed copy in lib/generated/ (verified by scripts/check-keyword-drift.mjs).
  console.warn(`[sync-lang-config] backend source unreachable at ${source} — using committed copy`);
  process.exit(0);
}

const raw = readFileSync(source, "utf8");
let parsed;
try {
  parsed = JSON.parse(raw);
} catch (err) {
  console.error(`[sync-lang-config] source is not valid JSON: ${err.message}`);
  process.exit(1);
}
if (!parsed.keywords || typeof parsed.keywords !== "object") {
  console.error(`[sync-lang-config] source missing top-level "keywords" object`);
  process.exit(1);
}

mkdirSync(destDir, { recursive: true });
const existing = existsSync(dest) ? readFileSync(dest, "utf8") : null;
if (existing === raw) {
  console.log(`[sync-lang-config] up to date (${Object.keys(parsed.keywords).length} keywords)`);
} else {
  writeFileSync(dest, raw, "utf8");
  console.log(`[sync-lang-config] ${source} -> ${dest}`);
}
