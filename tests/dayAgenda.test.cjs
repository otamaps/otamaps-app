const assert = require("node:assert/strict");
const test = require("node:test");
const {
  buildAgenda,
  finnishClock,
  rowStatus,
  showNextSchoolDay,
} = require("../.expo/day-agenda-test-build/dayAgendaCore.js");

const L = (start, end, code, extra = {}) => ({
  start, end, code, title: code, room: "A1", teacher: "T", ...extra,
});

test("lessons come in time order, with lunch on the lesson that holds it", () => {
  const rows = buildAgenda(
    [L("11:15", "13:00", "FY03.1"), L("08:15", "09:30", "ENA04.1"), L("09:45", "11:00", "MAA05.2")],
    { start: "11:40", end: "12:10" }
  );
  assert.deepEqual(rows.map((r) => r.kind), ["lesson", "lesson", "lesson"]);
  assert.deepEqual(rows.map((r) => r.code), ["ENA04.1", "MAA05.2", "FY03.1"]);
  assert.deepEqual(rows[2].lunch, { start: "11:40", end: "12:10" });
  assert.equal(rows[0].lunch, null);
});

test("a long gap becomes a free period; a 15-minute break does not", () => {
  const rows = buildAgenda([L("08:15", "09:30", "A1"), L("09:45", "11:00", "B1"), L("12:30", "13:45", "C1")], null);
  assert.deepEqual(rows.map((r) => r.kind), ["lesson", "lesson", "free", "lesson"]);
  assert.equal(rows[2].start, "11:00");
  assert.equal(rows[2].minutes, 90);
});

test("lunch outside every lesson gets its own row, in order", () => {
  const rows = buildAgenda([L("08:15", "09:30", "A1"), L("12:30", "13:45", "C1")], { start: "11:05", end: "11:40" });
  assert.deepEqual(rows.map((r) => r.kind), ["lesson", "free", "lunch", "lesson"]);
});

test("exams match on the course code without the group", () => {
  const rows = buildAgenda([L("08:15", "09:30", "maa05.2"), L("09:45", "11:00", "ENA04.1")], null, ["MAA05"]);
  assert.equal(rows[0].exam, true);
  assert.equal(rows[1].exam, false);
});

test("exams match when Wilma names the group and the course together", () => {
  // As Wilma sends it: see the server's fixture in `src/__tests__/helpers.ts`.
  const lessons = [L("08:15", "09:30", "KE06.07"), L("09:45", "11:00", "ENA04.1")];
  for (const course of ["KE06.07 KE06", "KE06 KE06.07", " ke06.07  ke06 ", "KE06.07", "KE06"]) {
    assert.deepEqual(buildAgenda(lessons, null, [course]).map((r) => r.exam), [true, false], course);
  }
});

test("times are normalised and empty lessons dropped", () => {
  const rows = buildAgenda([L("8:15:00", "9:30:00", "A1"), L("10:00", "10:00", "B1")], null);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].start, "08:15");
  assert.equal(finnishClock("08:15"), "8.15");
  assert.equal(buildAgenda([], null).length, 0);
});

test("rowStatus marks past, current and future", () => {
  const row = { start: "09:45", end: "11:00" };
  assert.equal(rowStatus(row, "09:00"), "future");
  assert.equal(rowStatus(row, "10:20"), "now");
  assert.equal(rowStatus(row, "11:00"), "past");
});

test("the next school day is shown only after noon and after the last lesson", () => {
  assert.equal(showNextSchoolDay(["09:30"], "11:00"), false);
  assert.equal(showNextSchoolDay(["09:30"], "12:00"), true);
  assert.equal(showNextSchoolDay(["14:30"], "14:45"), false);
  assert.equal(showNextSchoolDay(["14:30"], "15:00"), true);
  assert.equal(showNextSchoolDay([], "13:00"), true);
  assert.equal(showNextSchoolDay([], "08:00"), false);
});

const { visibleDays, pageDays, mondayOf, layoutLanes, daysAround } = require(
  "../.expo/day-agenda-test-build/dayAgendaCore.js"
);

// 2026-12-02 is a Wednesday; 2026-12-04 a Friday.
test("a week view shows Monday to Sunday of the selected day's week", () => {
  assert.deepEqual(visibleDays("2026-12-02", "week"), [
    "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06",
  ]);
  assert.equal(mondayOf("2026-12-06"), "2026-11-30"); // Sunday belongs to its own week
});

test("three days run straight through a weekend", () => {
  assert.deepEqual(visibleDays("2026-12-04", "three"), ["2026-12-04", "2026-12-05", "2026-12-06"]);
  assert.deepEqual(visibleDays("2026-12-02", "day"), ["2026-12-02"]);
});

test("paging moves a whole view", () => {
  assert.equal(pageDays("2026-12-04", "day", 1), "2026-12-05");
  assert.equal(pageDays("2026-12-02", "three", 1), "2026-12-05");
  assert.equal(pageDays("2026-12-02", "week", 1), "2026-12-07");
  assert.equal(pageDays("2026-12-02", "week", -1), "2026-11-23");
});

test("overlapping lessons split into lanes; others keep the full width", () => {
  assert.deepEqual(
    layoutLanes([
      { start: "08:15", end: "09:30" },
      { start: "09:00", end: "10:15" },
      { start: "10:30", end: "11:45" },
    ]),
    [{ lane: 0, lanes: 2 }, { lane: 1, lanes: 2 }, { lane: 0, lanes: 1 }],
  );
  // Back to back is not an overlap.
  assert.deepEqual(
    layoutLanes([{ start: "08:15", end: "09:30" }, { start: "09:30", end: "10:45" }]),
    [{ lane: 0, lanes: 1 }, { lane: 0, lanes: 1 }],
  );
  // A long lesson beside two short ones in turn: two lanes, the second reused.
  assert.deepEqual(
    layoutLanes([
      { start: "08:00", end: "12:00" },
      { start: "08:30", end: "09:30" },
      { start: "10:00", end: "11:00" },
    ]),
    [{ lane: 0, lanes: 2 }, { lane: 1, lanes: 2 }, { lane: 1, lanes: 2 }],
  );
});

test("the grid's days are whole weeks around today", () => {
  const days = daysAround("2026-12-03", 1, 1);
  assert.equal(days.length, 21);
  assert.equal(days[0], "2026-11-23");
  assert.equal(days[7], "2026-11-30");
  assert.equal(days[20], "2026-12-13");
});

const { palkkiNumber, palkkiByCode, buildAgenda: buildAgendaForPalkki } = require(
  "../.expo/day-agenda-test-build/dayAgendaCore.js"
);

test("reads a palkki's number from Wilma's names for it", () => {
  assert.equal(palkkiNumber("3"), 3);
  assert.equal(palkkiNumber("3. palkki"), 3);
  assert.equal(palkkiNumber("P12"), 12);
  assert.equal(palkkiNumber(""), null);
  assert.equal(palkkiNumber("–"), null);
  assert.equal(palkkiNumber("0"), null);
});

test("maps each selected course's group code to its palkki", () => {
  const map = palkkiByCode([
    { groupCode: "FY08.D2", bar: "4" },
    { groupCode: " maa09.01 ", bar: "2. palkki" },
    { groupCode: "BI02.08", bar: "" },
  ]);
  assert.equal(map.get("FY08.D2"), 4);
  assert.equal(map.get("MAA09.01"), 2);
  assert.equal(map.has("BI02.08"), false);
});

test("leaves out a code listed with two different palkit", () => {
  const map = palkkiByCode([
    { groupCode: "ENA01.02", bar: "1" },
    { groupCode: "ENA01.02", bar: "1" },
    { groupCode: "KE01.03", bar: "5" },
    { groupCode: "KE01.03", bar: "6" },
  ]);
  assert.equal(map.get("ENA01.02"), 1);
  assert.equal(map.has("KE01.03"), false);
});

test("keeps a lesson's palkki on its row", () => {
  const rows = buildAgendaForPalkki(
    [{ start: "08:30", end: "09:45", title: "Fysiikka", code: "FY08.D2", room: "A1", teacher: "", palkki: 4 }],
    null
  );
  assert.equal(rows[0].kind, "lesson");
  assert.equal(rows[0].palkki, 4);
});

const { palkkiByTime, palkkiAt } = require("../.expo/day-agenda-test-build/dayAgendaCore.js");

test("finds a friend's palkki from the time of one's own lesson", () => {
  const lesson = (start, palkki) => ({ start, end: "23:00", title: "", code: "", room: "", teacher: "", palkki });
  const times = palkkiByTime([
    { iso: "2026-12-08", agenda: [lesson("13:30", 1), lesson("8:30:00", 4), lesson("10:00", null)] },
    { iso: "2026-12-10", agenda: [lesson("11:20", 1)] },
  ]);
  assert.equal(palkkiAt(times, "2026-12-08", "13:30:00"), 1);
  assert.equal(palkkiAt(times, "2026-12-08", "08:30"), 4);
  assert.equal(palkkiAt(times, "2026-12-10", "11:20"), 1);
  // Same time on another day, and a time with no palkki, are not guessed.
  assert.equal(palkkiAt(times, "2026-12-09", "13:30"), null);
  assert.equal(palkkiAt(times, "2026-12-08", "10:00"), null);
});

test("leaves out a time two palkit share", () => {
  const lesson = (palkki) => ({ start: "09:00", end: "10:15", title: "", code: "", room: "", teacher: "", palkki });
  const times = palkkiByTime([{ iso: "2026-12-08", agenda: [lesson(2), lesson(3)] }]);
  assert.equal(palkkiAt(times, "2026-12-08", "09:00"), null);
});

const { roomBadge } = require("../.expo/day-agenda-test-build/dayAgendaCore.js");

test("names a room by its number alone, or by name for the named rooms", () => {
  assert.equal(roomBadge("Luokka 2101"), "2101");
  assert.equal(roomBadge("Biologia 1234"), "1234");
  assert.equal(roomBadge("Luokka A203"), "A203");
  assert.equal(roomBadge("2105"), "2105");
  assert.equal(roomBadge("Otasali 1001"), "Otasali");
  assert.equal(roomBadge("OTASALI"), "Otasali");
  assert.equal(roomBadge("Yrityskylä (3001)"), "Yrityskylä");
  assert.equal(roomBadge("Liikuntasali"), "Liikuntasali");
  assert.equal(roomBadge("Liikuntasali LI1"), "Liikuntasali");
  assert.equal(roomBadge("LI1"), "Liikuntasali");
  assert.equal(roomBadge(""), "");
});

const { roomLabel } = require("../.expo/day-agenda-test-build/dayAgendaCore.js");

test("puts a room's number, or its known name, before the rest", () => {
  assert.equal(roomLabel("Kemia 2313"), "2313 · Kemia");
  assert.equal(roomLabel("2313 Kemia"), "2313 · Kemia");
  assert.equal(roomLabel("Opetustila (3128)"), "3128 · Opetustila");
  assert.equal(roomLabel("2105"), "2105");
  assert.equal(roomLabel("OTASALI 1508"), "Otasali · 1508");
  assert.equal(roomLabel("Yrityskylä (3001)"), "Yrityskylä · 3001");
  assert.equal(roomLabel("Liikuntasali LI1"), "Liikuntasali · LI1");
  assert.equal(roomLabel("LI1"), "Liikuntasali · LI1");
  assert.equal(roomLabel("Piazza "), "Piazza");
  assert.equal(roomLabel("Viraston linjasto"), "Viraston linjasto");
  assert.equal(roomLabel(""), "");
});

const { colourLessons } = require("../.expo/day-agenda-test-build/dayAgendaCore.js");

test("lessons take their palkki when it arrives, and stay as they were otherwise", () => {
  const plain = [L("08:15", "09:30", "FY08.D2"), L("09:45", "11:00", "ENA04.1")];
  const palkit = new Map([["FY08.D2", 4]]);
  const coloured = colourLessons(plain, palkit);
  assert.deepEqual(coloured.map((lesson) => lesson.palkki ?? null), [4, null]);
  // The lesson with no palkki is the same object, and so is a whole day the
  // palkit do not change: the grid redraws only what is new.
  assert.equal(coloured[1], plain[1]);
  assert.equal(colourLessons(coloured, palkit), coloured);
  assert.equal(colourLessons(plain, new Map()), plain);
  // A course moved out of its palkki loses the colour.
  assert.equal(colourLessons(coloured, new Map())[0].palkki, null);
});
