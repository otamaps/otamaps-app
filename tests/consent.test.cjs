const assert = require("node:assert/strict");
const test = require("node:test");
const { mergeConsentChoices } = require("../.expo/consent-test-build/consentCore.js");

const choices = (friend, schedule, analytics, background) => ({
  friend_location_enabled: friend,
  schedule_sharing_enabled: schedule,
  anonymous_analytics_enabled: analytics,
  background_tracking_enabled: background,
});

/** The database's own rule, `user_preferences_background_requires_purpose`. */
const allowed = (row) =>
  !row.background_tracking_enabled || row.friend_location_enabled || row.anonymous_analytics_enabled;

test("turning off the last purpose turns background tracking off with it", () => {
  assert.deepEqual(
    mergeConsentChoices(choices(true, true, false, true), { friend_location_enabled: false }),
    choices(false, true, false, false),
  );
  assert.deepEqual(
    mergeConsentChoices(choices(false, false, true, true), { anonymous_analytics_enabled: false }),
    choices(false, false, false, false),
  );
});

test("background tracking stays on while another purpose is left", () => {
  assert.deepEqual(
    mergeConsentChoices(choices(true, false, true, true), { friend_location_enabled: false }),
    choices(false, false, true, true),
  );
});

test("a purpose turned back on does not bring background tracking with it", () => {
  assert.deepEqual(
    mergeConsentChoices(choices(false, false, false, false), { friend_location_enabled: true }),
    choices(true, false, false, false),
  );
});

test("an untouched choice keeps its value", () => {
  assert.deepEqual(
    mergeConsentChoices(choices(true, false, false, true), { schedule_sharing_enabled: true }),
    choices(true, true, false, true),
  );
});

test("no switch turned off can make a row the database refuses", () => {
  const values = [true, false];
  for (const f of values) for (const s of values) for (const a of values) for (const b of values) {
    const previous = choices(f, s, a, b);
    if (!allowed(previous)) continue;
    for (const key of Object.keys(previous)) {
      const next = mergeConsentChoices(previous, { [key]: false });
      assert.equal(next[key], false);
      assert.ok(allowed(next), `${JSON.stringify(previous)} with ${key} off`);
    }
  }
});
