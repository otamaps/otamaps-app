const assert = require("node:assert/strict");
const test = require("node:test");
const {
  finnishTime,
  matchRoomByText,
  occupancyText,
  pickLesson,
  pushRecent,
  roomDisplayName,
  roomKindLine,
  roomOccupancy,
  roomsForShortcut,
} = require("../.expo/map-sheet-test-build/mapSheetCore.js");

const lesson = (start, end, room = "2239") => ({
  start,
  end,
  title: "Biologia",
  code: "BI2",
  room,
});

test("points at the next lesson, even during one", () => {
  const day = [lesson("08:15", "09:30"), lesson("10:15", "11:30", "2241")];
  assert.deepEqual(pickLesson(day, "08:40"), {
    lesson: day[1],
    when: "next",
    minutes: 95,
  });
  assert.equal(pickLesson(day, "07:00").lesson, day[0]);
});

test("falls back to the lesson on now, then to nothing", () => {
  const day = [lesson("08:15", "09:30"), lesson("10:15", "11:30")];
  assert.deepEqual(pickLesson(day, "11:00"), {
    lesson: day[1],
    when: "now",
    minutes: 30,
  });
  assert.equal(pickLesson(day, "12:00"), null);
  assert.equal(pickLesson([], "09:00"), null);
});

test("writes times the Finnish way", () => {
  assert.equal(finnishTime("10:15"), "10.15");
  assert.equal(finnishTime("08:05"), "8.05");
});

const rooms = [
  { id: "a", room_number: "2239", title: "Biologia", floor: 2, color: "#EFF2F7" },
  { id: "b", room_number: "1102", title: "Opetustila", floor: 1, color: "#EFF2F7" },
  { id: "c", room_number: null, title: "WC | Naiset", floor: 1, color: "#E7F0FF" },
  { id: "d", room_number: null, title: "WC", floor: 3, color: "#E7F0FF" },
  { id: "e", room_number: null, title: "WC | Miehet", floor: 2, color: "#E7F0FF" },
  { id: "f", room_number: "2402", title: "OPO", floor: 2, color: "#EFF2F7" },
  { id: "g", room_number: null, title: "Terveydenhoitaja", floor: 1, color: "#EFF2F7" },
];

test("finds the room a Wilma room name means", () => {
  assert.equal(matchRoomByText(rooms, "2239").id, "a");
  assert.equal(matchRoomByText(rooms, " 2239 Biologia").id, "a");
  assert.equal(matchRoomByText(rooms, "terveydenhoitaja").id, "g");
  assert.equal(matchRoomByText(rooms, ""), null);
  assert.equal(matchRoomByText(rooms, "9999"), null);
});

test("names a room by number and name, skipping placeholders", () => {
  assert.equal(roomDisplayName(rooms[0]), "2239 Biologia");
  assert.equal(roomDisplayName(rooms[1]), "1102");
  assert.equal(roomDisplayName(rooms[2]), "WC | Naiset");
  assert.equal(roomKindLine(rooms[0]), "Opetustila · 2. kerros");
  assert.equal(roomKindLine(rooms[3]), "WC · 3. kerros");
});

test("says whether a room is in use and until when", () => {
  const bookings = [
    { start: "08:15", end: "09:30" },
    { start: "09:30", end: "10:00" },
    { start: "11:45", end: "13:00" },
  ];
  assert.deepEqual(roomOccupancy(bookings, "08:30"), { state: "busy", until: "10:00" });
  assert.deepEqual(roomOccupancy(bookings, "10:30"), { state: "free", nextStart: "11:45" });
  assert.deepEqual(roomOccupancy(bookings, "14:00"), { state: "free", nextStart: null });
});

test("words a room's state for its card", () => {
  assert.equal(occupancyText({ state: "busy", until: "10:00" }), "Käytössä 10.00 asti");
  assert.equal(occupancyText({ state: "free", nextStart: "08:15" }), "Vapaa 8.15 asti");
  assert.equal(occupancyText({ state: "free", nextStart: null }), "Vapaa loppupäivän");
});

test("lists a shortcut's rooms nearest floor first", () => {
  assert.deepEqual(
    roomsForShortcut(rooms, "wc", 2).map((room) => room.id),
    ["e", "d", "c"],
  );
  assert.deepEqual(roomsForShortcut(rooms, "opo", 1).map((room) => room.id), ["f"]);
  assert.deepEqual(roomsForShortcut(rooms, "health", 1).map((room) => room.id), ["g"]);
});

test("keeps recent rooms newest first without repeats", () => {
  assert.deepEqual(pushRecent(["a", "b"], "b"), ["b", "a"]);
  assert.deepEqual(pushRecent(["a", "b", "c"], "d", 3), ["d", "a", "b"]);
});
