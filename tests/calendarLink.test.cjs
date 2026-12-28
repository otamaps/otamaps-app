const assert = require("node:assert/strict");
const { test } = require("node:test");
const { calendarLinkTarget } = require("../.expo/calendar-link-test-build/calendarLinkCore.js");

test("a lesson opens its day", () => {
  assert.equal(
    calendarLinkTarget("https://otamaps.fi/avaa/tunti?paiva=2027-01-11&alku=08%3A15"),
    "/home?paiva=2027-01-11",
  );
  assert.equal(calendarLinkTarget("/avaa/tunti?paiva=2027-01-11"), "/home?paiva=2027-01-11");
});

test("the web page's button works in every variant of the app", () => {
  for (const start of ["otamapsapp://", "otamapsapp:///", "otamapsdev://"]) {
    assert.equal(calendarLinkTarget(`${start}avaa/tunti?paiva=2027-01-11`), "/home?paiva=2027-01-11");
  }
});

test("a room opens on the map, with spaces and letters kept", () => {
  assert.equal(
    calendarLinkTarget("https://otamaps.fi/avaa/huone?nimi=Iso+sali+%C3%84"),
    "/map?roomQuery=Iso%20sali%20%C3%84",
  );
});

test("a link with nothing usable in it still opens the tab", () => {
  assert.equal(calendarLinkTarget("https://otamaps.fi/avaa/tunti?paiva=../me"), "/home");
  assert.equal(calendarLinkTarget("https://otamaps.fi/avaa/huone?nimi=%E0%A4%A"), "/map");
});

test("other links are left alone", () => {
  for (const link of [
    "otamapsapp://me/calendar?code=x&state=y",
    "https://otamaps.fi/privacy",
    "https://example.com/avaa/tunti?paiva=2027-01-11",
    "/home",
    "",
  ]) {
    assert.equal(calendarLinkTarget(link), null);
  }
});
