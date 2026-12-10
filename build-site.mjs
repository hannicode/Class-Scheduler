// Rebuild the published reader site from data/ and the saved schedule.
// Run with: npm run build:site

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadData, readSavedSchedule } from "./data.js";
import { buildSite } from "./site.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const data = loadData({ dataDir: path.join(ROOT, "data"), outDir: ROOT });
const saved = readSavedSchedule(ROOT);
const files = buildSite({
  data,
  placements: saved ? saved.placements : [],
  generatedAt: saved ? saved.savedAt : new Date(),
});

for (const [name, text] of Object.entries(files)) {
  const target = path.join(ROOT, name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
  console.log(`wrote ${name}`);
}
