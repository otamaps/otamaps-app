const assert = require("node:assert/strict");
const test = require("node:test");
const {
  buildWidgetDay,
  buildWidgetLunch,
  buildWidgetMenu,
  epochSecondsAt,
  mergeWidgetData,
} = require("../.expo/widget-data-test-build/widgetDataCore.js");

const day = new Date(2026, 11, 7); // Monday 7.12.2026, local time

test("a long room name is cut after its number", () => {
  const { segments } = buildWidgetDay({
    lessons: [{ start: "08:15", end: "09:30", title: "Kemia", room: "Kemian ja fysiikan luokka 2313" }],
    lunch: null,
    day,
    dayISO: "2026-12-07",
    label: "Maanantai",
  });
  assert.match(segments[0].room, /^2313 · Kemian.*…$/);
});

test("epochSecondsAt reads the clock in local time", () => {
  const expected = new Date(2026, 11, 7, 8, 15).getTime() / 1000;
  assert.equal(epochSecondsAt(day, "08:15"), expected);
});

test("buildWidgetDay keeps the whole day, lunch included, in order", () => {
  const result = buildWidgetDay({
    lessons: [
      { start: "10:30", end: "12:45", title: "Matematiikka", code: "MAA05.2", room: "B203" },
      { start: "08:15", end: "09:30", title: "Englanti", code: "ENA04.1", room: "A101" },
    ],
    lunch: { startTime: "11:05", endTime: "11:40", shift: 2 },
    day,
    dayISO: "2026-12-07",
    label: "Maanantai 7.12.",
  });
  assert.equal(result.dayISO, "2026-12-07");
  assert.deepEqual(
    result.segments.map((s) => s.title),
    ["ENA04.1", "MAA05.2", "Lounas"]
  );
  assert.equal(result.segments[2].isLunch, true);
  assert.equal(result.segments[0].isLunch, undefined);
  assert.equal(result.segments[0].room, "A101");
});

test("buildWidgetDay falls back to the title and drops empty lessons", () => {
  const result = buildWidgetDay({
    lessons: [
      { start: "08:15", end: "09:30", title: "Opinto-ohjaus" },
      { start: "10:00", end: "10:00", title: "Tyhjä", code: "X1" },
    ],
    lunch: null,
    day,
    dayISO: "2026-12-07",
    label: "Maanantai 7.12.",
  });
  assert.deepEqual(result.segments.map((s) => s.title), ["Opinto-ohjaus"]);
});

test("buildWidgetLunch converts the shift and rejects a backwards window", () => {
  const lunch = buildWidgetLunch(
    { startTime: "11:05:00", endTime: "11:40:00", shift: 1 },
    day,
    "2026-12-07"
  );
  assert.equal(lunch.shift, 1);
  assert.equal(lunch.end - lunch.start, 35 * 60);
  assert.equal(
    buildWidgetLunch({ startTime: "12:00", endTime: "11:00", shift: null }, day, "2026-12-07"),
    null
  );
  assert.equal(buildWidgetLunch(null, day, "2026-12-07"), null);
});

test("buildWidgetMenu takes the first three dishes across sections", () => {
  const menu = buildWidgetMenu(
    [
      { meals: [{ name: "Broileria " }, { name: "Kasviskeitto" }] },
      { meals: [{ name: "Salaatti" }, { name: "Leipä" }] },
    ],
    "2026-12-07"
  );
  assert.deepEqual(menu.meals, ["Broileria", "Kasviskeitto", "Salaatti"]);
  assert.equal(buildWidgetMenu([], "2026-12-07"), null);
  assert.equal(buildWidgetMenu(null, "2026-12-07"), null);
});

test("mergeWidgetData keeps what the update leaves out", () => {
  const first = mergeWidgetData(null, { menu: { dayISO: "2026-12-07", meals: ["A"] } });
  const second = mergeWidgetData(first, { lunch: null });
  assert.equal(second.v, 1);
  assert.deepEqual(second.menu.meals, ["A"]);
  assert.equal(second.lunch, null);
});
