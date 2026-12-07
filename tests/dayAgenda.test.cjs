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
