const assert = require("node:assert/strict");
const test = require("node:test");
const {
  durationText,
  firstNames,
  friendDay,
  friendsFree,
  friendsInLesson,
  todayCard,
  untilText,
} = require("../.expo/today-card-test-build/todayCardCore.js");

const MON = "2026-12-14";
const L = (start, end, code, room = "2408") => ({ start, end, code, title: code, room, teacher: "" });
const F = (start, end, code, extra = {}) => ({ date: MON, start, end, code, subject: code, room: "2408", ...extra });
const friend = (name, lessons, shifts = [], iso = MON) =>
  friendDay({ id: name, name, color: "#000" }, lessons, iso, shifts);
const names = (list) => list.map((f) => f.name);

test("same lesson means the same group at the same time", () => {
  const friends = [
    friend("Aino", [F("8:15", "9:30", "ena05.3")]),
    friend("Olli", [F("08:15", "09:30", "ENA05.2")]),
    friend("Eino", [F("09:45", "11:00", "ENA05.3")]),
  ];
  assert.deepEqual(names(friendsInLesson(L("08:15", "09:30", "ENA05.3"), friends)), ["Aino"]);
});

test("without a code, the subject and the room must both agree", () => {
  const lesson = { start: "08:15", title: "Ryhmänohjaus", code: "", room: "2408" };
  const friends = [
    friend("Aino", [F("08:15", "09:30", "", { subject: "Ryhmänohjaus" })]),
    friend("Eino", [F("08:15", "09:30", "", { subject: "Ryhmänohjaus", room: "2239" })]),
    friend("Olli", [F("08:15", "09:30", "", { subject: "Ryhmänohjaus", room: "" })]),
  ];
  assert.deepEqual(names(friendsInLesson(lesson, friends)), ["Aino"]);
});

test("free means at school with no lesson in the window", () => {
  const window = { start: "11:00", end: "13:15" };
  const friends = [
    friend("Aino", [F("08:15", "09:30", "A"), F("13:15", "14:30", "B")]),
    friend("Busy", [F("08:15", "09:30", "A"), F("12:00", "13:00", "B"), F("13:15", "14:30", "C")]),
    friend("Gone", [F("08:15", "11:00", "A")]),
    friend("Later", [F("13:15", "14:30", "A")]),
  ];
  assert.deepEqual(names(friendsFree(window, friends)), ["Aino"]);
});

test("a friend with nothing shared for the day is not counted at all", () => {
  assert.equal(friend("Aino", [F("08:15", "09:30", "A")], [], "2026-12-15"), null);
});

const day = {
  iso: MON,
  agenda: [L("08:15", "09:30", "ENA05.3"), L("09:45", "11:00", "MAA06.1", "2239"), L("13:15", "14:30", "KE04.1", "2321")],
  lunch: { start: "11:45:00", end: "12:15:00" },
};
const tuesday = { iso: "2026-12-15", agenda: [L("09:45", "11:00", "MAA06.1", "2239")], lunch: null };
const shifts = [{ weekday: 1, startTime: "11:45:00", endTime: "12:15:00", shift: 1, courseCodes: ["MAA06.1"] }];
const friends = [
  friend("Aino", [F("08:15", "09:30", "ENA05.3"), F("09:45", "11:00", "MAA06.1"), F("13:15", "14:30", "X")], shifts),
  friend("Veera", [F("09:45", "11:30", "Y"), F("13:15", "14:30", "KE04.1")]),
];
const at = (now, days = [day, tuesday]) =>
  todayCard({
    todayISO: MON,
    now,
    dayFor: (iso) => days.find((d) => d.iso === iso),
    friendsOn: (iso) => (iso === MON ? friends : []),
  });

test("the card follows the day", () => {
  const morning = at("08:02");
  assert.equal(morning.kind, "next");
  assert.equal(morning.minutes, 13);
  assert.deepEqual(names(morning.friends), ["Aino"]);

  const lesson = at("08:15");
  assert.equal(lesson.kind, "now");
  assert.equal(lesson.minutes, 75);
  assert.equal(lesson.next.code, "MAA06.1");

  // A quarter-hour break is on the way to the next lesson, not free time.
  assert.equal(at("09:35").kind, "next");

  const free = at("11:10");
  assert.equal(free.kind, "free");
  assert.equal(free.until, "13:15");
  assert.deepEqual(names(free.friends), ["Aino"]);
  // Veera's lesson is over by now, so she counts from here on.
  assert.deepEqual(names(at("11:30").friends), ["Aino", "Veera"]);

  assert.equal(at("11:34").kind, "free");
  const lunch = at("11:35");
  assert.equal(lunch.kind, "lunch");
  assert.equal(lunch.start, "11:45");
  assert.deepEqual(names(lunch.friends), ["Aino"]);
  assert.equal(at("12:15").kind, "free");

  const after = at("14:30");
  assert.equal(after.kind, "later");
  assert.equal(after.iso, "2026-12-15");
});

test("the next school day is never guessed past a day still loading", () => {
  const wednesday = { iso: "2026-12-16", agenda: [L("08:15", "09:30", "A")], lunch: null };
  assert.equal(at("15:00", [day, wednesday]), null);
  const empty = { iso: "2026-12-15", agenda: [], lunch: null };
  assert.equal(at("15:00", [day, empty, wednesday]).iso, "2026-12-16");
  assert.equal(at("15:00", [tuesday]), null);
});

test("a holiday is named as one, not as the lesson after it", () => {
  const empty = (iso) => ({ iso, agenda: [], lunch: null });
  const lesson = L("13:30", "14:45", "MAA06.1", "4265");
  // Every day of December and January, with lessons only on the ones given.
  const from = (todayISO, now, school) =>
    todayCard({
      todayISO,
      now,
      dayFor: (iso) => (school.includes(iso) ? { iso, agenda: [lesson], lunch: null } : empty(iso)),
      friendsOn: () => [],
    });

  // Christmas Eve, a Thursday, with school from the second Thursday after it.
  const christmas = from("2026-12-24", "19:50", ["2027-01-07"]);
  assert.equal(christmas.kind, "break");
  assert.equal(christmas.iso, "2027-01-07");
  assert.equal(christmas.start, "13:30");
  // To the end of the holiday, until the evening before school.
  assert.equal(from("2027-01-03", "12:00", ["2027-01-07"]).kind, "break");
  assert.equal(from("2027-01-05", "12:00", ["2027-01-07"]).kind, "break");
  assert.equal(from("2027-01-06", "12:00", ["2027-01-07"]).kind, "later");
  // From the last lesson before it, too.
  assert.equal(from("2026-12-22", "15:00", ["2026-12-22", "2027-01-07"]).kind, "break");

  // A weekend, or a weekend with one day off, is not a break.
  assert.equal(from("2026-12-18", "15:00", ["2026-12-18", "2026-12-21"]).kind, "later");
  assert.equal(from("2026-12-19", "12:00", ["2026-12-21"]).kind, "later");
  assert.equal(from("2026-12-17", "15:00", ["2026-12-17", "2026-12-21"]).kind, "later");
});

test("lunch says nothing on a day with no lessons", () => {
  const holiday = { iso: MON, agenda: [], lunch: { start: "11:45", end: "12:15" } };
  assert.equal(at("11:50", [holiday, tuesday]).kind, "later");
});

test("names and times read as Finnish", () => {
  const people = (...list) => list.map((name) => ({ name }));
  assert.equal(firstNames(people("Aino Virta")), "Aino");
  assert.equal(firstNames(people("Aino", "Eino")), "Aino ja Eino");
  assert.equal(firstNames(people("Aino", "Eino", "Veera")), "Aino, Eino ja Veera");
  assert.equal(firstNames(people("Aino", "Eino", "Veera", "Olli")), "Aino, Eino ja 2 muuta");
  assert.equal(durationText(13), "13 min");
  assert.equal(durationText(120), "2 h");
  assert.equal(durationText(125), "2 h 5 min");
  assert.equal(untilText(61, "09:45"), "klo 9.45");
});
