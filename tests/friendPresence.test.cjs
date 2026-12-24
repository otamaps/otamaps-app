const assert = require("node:assert/strict");
const test = require("node:test");
const {
  comparePlaced,
  friendPlace,
  friendPlaceDetails,
  friendPlaceLabel,
  seenAgo,
} = require("../.expo/friend-presence-test-build/friendPresenceCore.js");

const now = new Date(2026, 11, 14, 9, 20); // Monday 9.20
const ago = (minutes) => new Date(now.getTime() - minutes * 60_000).toISOString();
const rooms = [
  { id: "r1", room_number: "2239", title: "Biologia", floor: 2 },
  { id: "r2", room_number: "U261", title: null, floor: 1 },
  { id: "r3", room_number: "", title: "Liikuntasali", floor: 0 },
];
const lesson = (over = {}) => ({ date: "2026-12-14", start: "08:30", end: "09:45", room: "2239", ...over });
const friend = (over = {}) => ({
  location: [24.8, 60.1], floor: 2, lastSeen: ago(1), room_id: "r1", lessons: [], ...over,
});
/** Someone whose phone has reported no place at all. */
const unplaced = (over = {}) => friend({ location: null, room_id: null, lastSeen: null, ...over });
const label = (value) => friendPlaceLabel(friendPlace(value, rooms, now), now);

test("a position is live, then recent, then no longer a place", () => {
  assert.equal(label(friend({ lastSeen: ago(5) })), "2239 · Nyt");
  assert.equal(label(friend({ lastSeen: ago(12) })), "2239 · 12 min sitten");
  assert.equal(label(friend({ lastSeen: ago(30) })), "2239 · 30 min sitten");
  assert.equal(friendPlace(friend({ lastSeen: ago(31) }), rooms, now).kind, "unknown");
  assert.equal(label(friend({ lastSeen: ago(60 * 24 * 21) })), "Viimeksi 23.11.");
});

test("a beacon's room is a place even without coordinates", () => {
  assert.equal(label(friend({ location: null })), "2239 · Nyt");
  assert.equal(label(friend({ location: null, room_id: null })), "Viimeksi 1 min sitten");
});

test("a phone clock behind the server's still reads as live", () => {
  assert.equal(label(friend({ lastSeen: ago(-3) })), "2239 · Nyt");
});

test("the timetable stands in only without a usable position", () => {
  assert.equal(label(friend({ lessons: [lesson({ room: "U261" })] })), "2239 · Nyt");
  const old = friendPlace(friend({ lastSeen: ago(90), lessons: [lesson({ room: "U261" })] }), rooms, now);
  assert.deepEqual(old, { kind: "lesson", roomId: "r2", room: "U261", floor: 1, until: "09:45" });
  assert.equal(friendPlaceLabel(old, now), "U261 · Lukujärjestyksen mukaan");
  assert.equal(friendPlaceDetails(old, now).detail, "Lukujärjestyksen mukaan, 9.45 asti");
});

test("last week's, another day's, finished and coming lessons place nobody", () => {
  for (const value of [
    lesson({ date: "2026-12-07" }),
    lesson({ date: "2026-12-15" }),
    lesson({ start: "08:00", end: "09:20" }),
    lesson({ start: "09:21", end: "10:00" }),
  ]) {
    assert.equal(friendPlace(unplaced({ lessons: [value] }), rooms, now).kind, "unknown");
  }
});

test("a lesson's room is never guessed from part of a number", () => {
  const at = (room) => friendPlace(unplaced({ lessons: [lesson({ room })] }), rooms, now);
  assert.equal(at("2239 Biologia").roomId, "r1");
  assert.equal(at("2239, 2240").roomId, "r1");
  assert.equal(at("liikuntasali").roomId, "r3");
  assert.equal(at("223").roomId, null);
  assert.equal(at("223").room, "223");
  assert.equal(at("").roomId, null);
  assert.equal(friendPlaceLabel(at(""), now), "Tunnilla · Lukujärjestyksen mukaan");
});

test("overlapping lessons use the one that ends first", () => {
  const lessons = [lesson(), lesson({ start: "09:00", end: "09:30", room: "U261" })];
  assert.equal(friendPlace(unplaced({ lessons }), rooms, now).room, "U261");
});

test("friends saved by an older version have no lessons or room", () => {
  const old = { location: [1, 2], floor: 1, lastSeen: ago(1) };
  assert.equal(label(old), "Koulussa · Nyt");
  assert.equal(label({ location: null, floor: null, lastSeen: null }), "Ei sijaintia");
  assert.equal(label(friend({ lastSeen: "rikki" })), "Ei sijaintia");
});

test("says when someone was seen in calendar days", () => {
  assert.equal(seenAgo(now.getTime() - 30_000, now), "nyt");
  assert.equal(seenAgo(new Date(2026, 11, 14, 7, 5).getTime(), now), "tänään 7.05");
  assert.equal(seenAgo(new Date(2026, 11, 13, 23, 50).getTime(), now), "eilen");
  assert.equal(seenAgo(new Date(2026, 11, 10, 12, 0).getTime(), now), "4 päivää sitten");
  assert.equal(seenAgo(new Date(2025, 11, 10).getTime(), now), "10.12.2025");
});

test("orders live, recent, in a lesson, then the rest", () => {
  const place = (value) => friendPlace(value, rooms, now);
  const list = [
    { name: "Eetu", place: place(unplaced()) },
    { name: "Daavid", place: place(friend({ lastSeen: ago(500) })) },
    { name: "Cecilia", place: place(unplaced({ lessons: [lesson()] })) },
    { name: "Bea", place: place(friend({ lastSeen: ago(10) })) },
    { name: "Åke", place: place(friend({ lastSeen: ago(1) })) },
    { name: "Aino", place: place(friend({ lastSeen: ago(3) })) },
  ];
  assert.deepEqual(
    list.sort(comparePlaced).map((entry) => entry.name),
    ["Aino", "Åke", "Bea", "Cecilia", "Daavid", "Eetu"],
  );
});
