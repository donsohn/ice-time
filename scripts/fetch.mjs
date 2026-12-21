// Pulls City of Toronto drop-in programs from Open Data, keeps skating/shinny/stick & puck
// at the rinks in data/rinks.json, and writes data/sessions.json for the next 14 days.
// Run: node scripts/fetch.mjs
import { readFile, writeFile } from "node:fs/promises";

const CKAN = "https://ckan0.cf.opendata.inter.prod-toronto.ca/api/3/action";
const PACKAGE = "registered-programs-and-drop-in-courses-offering";
const DAYS_AHEAD = 14;

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
// Look up a field by any of several possible column names, ignoring case/spaces.
const pick = (row, ...names) => {
  const keys = Object.keys(row);
  for (const n of names) {
    const k = keys.find((k) => norm(k) === norm(n));
    if (k !== undefined && row[k] !== null && row[k] !== "") return row[k];
  }
  return undefined;
};

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

// Read every row of a datastore resource (paged).
async function datastoreRows(resourceId) {
  const rows = [];
  for (let offset = 0; ; offset += 32000) {
    const j = await getJson(`${CKAN}/datastore_search?resource_id=${resourceId}&limit=32000&offset=${offset}`);
    rows.push(...j.result.records);
    if (j.result.records.length < 32000) return rows;
  }
}

export function classify(title) {
  const t = title.toLowerCase();
  if (/stick\s*(and|&|n)\s*puck/.test(t)) return "stick";
  if (/shinny|hockey/.test(t)) return "shinny";
  if (/skat/.test(t) && !/lesson|learn|figure|ringette|speed/.test(t)) return "skate";
  return null;
}

// Ages are in years (strings like "6" or "None"); 90+ means no upper limit.
function toYears(v) {
  const n = Number(v);
  if (v === undefined || v === null || v === "" || !Number.isFinite(n)) return null;
  return n >= 90 ? null : n;
}

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDate = (s) => {
  const m = String(s).match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};
const DOW = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

async function main() {
  const { rinks } = JSON.parse(await readFile(new URL("../data/rinks.json", import.meta.url)));
  const pkg = await getJson(`${CKAN}/package_show?id=${PACKAGE}`);
  const res = pkg.result.resources.filter((r) => r.datastore_active);
  const find = (re) => res.find((r) => re.test(r.name));
  const dropRes = find(/drop.?in/i);
  const locRes = find(/location/i);
  if (!dropRes || !locRes) throw new Error("Resources not found: " + res.map((r) => r.name).join(", "));

  const [drops, locs] = await Promise.all([datastoreRows(dropRes.id), datastoreRows(locRes.id)]);

  // Map City location id -> our rink
  const locToRink = new Map();
  const cityLocs = {};
  for (const l of locs) {
    const id = String(pick(l, "Location ID", "LocationID"));
    const name = String(pick(l, "Location Name", "LocationName") ?? "");
    const rink = rinks.find((r) => r.match.some((m) => norm(m) === norm(name)));
    if (rink) {
      locToRink.set(id, rink.id);
      cityLocs[rink.id] ??= [];
      cityLocs[rink.id].push({ id, name, address: [pick(l, "Street No"), pick(l, "Street Name")].filter(Boolean).join(" ") });
    }
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const until = new Date(today);
  until.setDate(until.getDate() + DAYS_AHEAD);

  const sessions = [];
  const seen = new Set();
  for (const d of drops) {
    const rinkId = locToRink.get(String(pick(d, "Location ID", "LocationID")));
    if (!rinkId) continue;
    const title = String(pick(d, "Course Title", "CourseTitle") ?? "").trim();
    const activity = classify(title);
    if (!activity) continue;

    const first = parseDate(pick(d, "First Date", "FirstDate"));
    const last = parseDate(pick(d, "Last Date", "LastDate")) ?? first;
    if (!first) continue;
    const dowField = String(pick(d, "DayOftheWeek", "Day of the Week", "Day") ?? "").toLowerCase();
    const sh = +pick(d, "Start Hour", "StartHour"), sm = +(pick(d, "Start Minute", "Start Min", "StartMinute") ?? 0);
    const eh = +pick(d, "End Hour", "EndHour"), em = +(pick(d, "End Min", "End Minute", "EndMinute") ?? 0);
    if (!Number.isFinite(sh) || !Number.isFinite(eh)) continue;

    for (let day = new Date(Math.max(first, today)); day <= last && day < until; day.setDate(day.getDate() + 1)) {
      if (first.getTime() !== last.getTime() && dowField && !dowField.includes(DOW[day.getDay()])) continue;
      const date = ymd(day);
      const s = { rink: rinkId, title, activity, date,
        start: `${date}T${pad(sh)}:${pad(sm)}`, end: `${date}T${pad(eh)}:${pad(em)}`,
        ageMin: toYears(pick(d, "Age Min", "AgeMin")), ageMax: toYears(pick(d, "Age Max", "AgeMax")) };
      const key = `${s.rink}|${s.start}|${s.title}`;
      if (!seen.has(key)) { seen.add(key); sessions.push(s); }
    }
  }
  sessions.sort((a, b) => a.start.localeCompare(b.start));

  const out = { generatedAt: new Date().toISOString(), source: "City of Toronto Open Data — drop-in programs", cityLocations: cityLocs, sessions };
  await writeFile(new URL("../data/sessions.json", import.meta.url), JSON.stringify(out, null, 1));
  const missing = rinks.filter((r) => !cityLocs[r.id]).map((r) => r.name);
  console.log(`Wrote ${sessions.length} sessions. Rinks with no City match: ${missing.join(", ") || "none"}`);
}

// Rink alerts (closures, ice conditions, maintenance) from the City's live feed.
// Matched to our rinks by every City location id we know for them (data/sessions.json cityLocations + cityId).
const ALERTS_URL = "https://www.toronto.ca/data/parks/live/skate_allupdates.json";
const STATUS = { 0: "closed", 1: "open", 2: "notice" };
async function alerts() {
  const { rinks } = JSON.parse(await readFile(new URL("../data/rinks.json", import.meta.url)));
  let cityLocs = {};
  try { cityLocs = JSON.parse(await readFile(new URL("../data/sessions.json", import.meta.url))).cityLocations || {}; } catch {}
  const feed = await getJson(ALERTS_URL);
  const out = {};
  for (const r of rinks) {
    const ids = new Set([String(r.cityId), ...(cityLocs[r.id] || []).map((l) => String(l.id))]);
    const list = [...ids].flatMap((id) => feed.locations?.[`id_${id}`] || [])
      .filter((a) => a && a.Category === "Skate")
      .map((a) => ({
        status: STATUS[a.Status] ?? "notice",
        reason: a.Reason || null,
        comment: (a.Comments || "").trim() || null,
        asset: a.AssetName || null,
        posted: a.PostedDate || null,
      }));
    if (list.length) out[r.id] = list;
  }
  await writeFile(new URL("../data/alerts.json", import.meta.url),
    JSON.stringify({ generatedAt: new Date().toISOString(), source: ALERTS_URL, alerts: out }, null, 1));
  console.log(`Alerts: ${Object.keys(out).length} rinks with notices (${Object.keys(out).join(", ") || "none"})`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const run = process.argv.includes("--alerts") ? alerts() : main().then(alerts);
  run.catch((e) => { console.error(e); process.exit(1); });
}
