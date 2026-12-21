// Builds data/intersections.json from the City of Toronto "Intersection File" (Open Data),
// trimmed to real street crossings so the app can look up "Keele & Bloor" instantly, offline.
// Run occasionally: node scripts/build-intersections.mjs   (streets rarely change)
import { writeFile } from "node:fs/promises";

const CKAN = "https://ckan0.cf.opendata.inter.prod-toronto.ca/api/3/action";
const pkg = await (await fetch(`${CKAN}/package_show?id=intersection-file-city-of-toronto`)).json();
const res = pkg.result.resources.find((r) => r.name === "Centreline Intersection - 4326.csv");
const csv = await (await fetch(res.url)).text();

// Minimal CSV parser (quoted fields with doubled quotes).
function* rows(text) {
  let field = "", row = [], q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field.replace(/\r$/, "")); yield row; row = []; field = ""; }
    else field += c;
  }
  if (field || row.length) { row.push(field); yield row; }
}

const it = rows(csv);
const head = it.next().value;
const iDesc = head.indexOf("INTERSECTION_DESC"), iClass = head.indexOf("CLASSIFICATION_DESC"), iGeo = head.indexOf("geometry");
const SKIP_STREET = /^(ln|lane)\b|\btrl$|\btrail$|\bramp\b|\bhwy\b.*\bramp|^pedestrian|^walkway/i;
const out = [];
for (const r of it) {
  if (!r[iDesc] || /pseudo|cul de sac|expressway/i.test(r[iClass] || "")) continue;
  const streets = [...new Set(r[iDesc].split("/").map((s) => s.trim()).filter((s) => s && !SKIP_STREET.test(s)))];
  if (streets.length < 2) continue;
  const m = (r[iGeo] || "").match(/\[\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (!m) continue;
  out.push([streets.join("/"), +(+m[2]).toFixed(5), +(+m[1]).toFixed(5)]);
}
await writeFile(new URL("../data/intersections.json", import.meta.url), JSON.stringify(out));
console.log(`Wrote ${out.length} intersections`);
