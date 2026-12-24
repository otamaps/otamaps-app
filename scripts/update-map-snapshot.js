/**
 * Refreshes `lib/mapSnapshot.json`, the map the app shows on a new phone when
 * the server cannot be reached. Run it before a release, with the server up:
 *
 *   yarn update:map-snapshot
 *
 * `--from <file>` reads `{ rooms, features }` from a file instead, for when
 * all there is is a backup.
 */
/* global __dirname */
const fs = require("node:fs");
const path = require("node:path");

const OUTPUT = path.join(__dirname, "../lib/mapSnapshot.json");

// Named one by one, as the file is in Git and in the app: a column added to the
// table later stays out until it is added here. Descriptions can hold a staff
// member's name, and are included on purpose.
const ROOM_FIELDS = [
  "id", "room_number", "title", "description", "seats", "type", "equipment", "wilma_id",
  "bookable", "image_url", "color", "geometry", "wallified", "floor",
];
const FEATURE_FIELDS = ["id", "geometry", "floor", "type", "properties"];

/** Eight decimals are a millimetre. The editor saves twice as many. */
function rounded(value) {
  if (typeof value === "number") return Number(value.toFixed(8));
  return Array.isArray(value) ? value.map(rounded) : value;
}

function pick(row, fields) {
  const picked = Object.fromEntries(fields.map((field) => [field, row[field] ?? null]));
  // A few old features hold their shape as text. They are kept as they are, so
  // that the app treats them as it does the server's.
  if (picked.geometry && typeof picked.geometry === "object") {
    picked.geometry = { ...picked.geometry, coordinates: rounded(picked.geometry.coordinates) };
  }
  return picked;
}

const byId = (a, b) => (a.id < b.id ? -1 : 1);

function buildSnapshot({ rooms, features }) {
  return {
    rooms: rooms.map((room) => pick(room, ROOM_FIELDS)).sort(byId),
    features: features
      // The image traced in the editor, which the app never draws.
      .filter((feature) => feature.type !== "floor-plan")
      .map((feature) => pick(feature, FEATURE_FIELDS))
      .sort(byId),
  };
}

/** One row on each line, so that a diff shows which rooms changed. */
function format({ rooms, features }) {
  const lines = (rows) => rows.map((row) => JSON.stringify(row)).join(",\n");
  return `{"rooms":[\n${lines(rooms)}\n],"features":[\n${lines(features)}\n]}\n`;
}

async function download() {
  const { env } = require("../eas.json").build.production;
  const read = async (table, columns) => {
    const response = await fetch(
      `${env.EXPO_PUBLIC_SUPABASE_URL}/rest/v1/${table}?select=${columns.join(",")}`,
      { headers: { apikey: env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY } },
    );
    if (!response.ok) throw new Error(`Reading ${table} failed: HTTP ${response.status}`);
    return response.json();
  };
  const [rooms, features] = await Promise.all([
    read("rooms", ROOM_FIELDS),
    read("features", FEATURE_FIELDS),
  ]);
  return { rooms, features };
}

/** Rows the database hid, or a half-answered request, must not become the map. */
function assertComplete(next, current) {
  for (const table of ["rooms", "features"]) {
    if (next[table].length === 0 || next[table].length < (current?.[table].length ?? 0) / 2) {
      throw new Error(`Only ${next[table].length} ${table}: the old file is kept.`);
    }
  }
}

async function main() {
  const from = process.argv.indexOf("--from");
  const source = from > 0 ? JSON.parse(fs.readFileSync(process.argv[from + 1], "utf8")) : await download();
  const next = buildSnapshot(source);
  const current = fs.existsSync(OUTPUT) ? JSON.parse(fs.readFileSync(OUTPUT, "utf8")) : null;
  assertComplete(next, current);
  fs.writeFileSync(OUTPUT, format(next));
  console.log(`Saved ${next.rooms.length} rooms and ${next.features.length} features.`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { assertComplete, buildSnapshot, format };
