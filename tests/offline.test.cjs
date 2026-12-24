const assert = require("node:assert/strict");
const test = require("node:test");
const {
  chooseSession,
  isGatewayFailure,
  isLoginUndecided,
  isSameRows,
  isSessionExpired,
  mayReplaceRows,
  parseSavedRows,
  parseSavedSession,
} = require("../.expo/offline-test-build/offlineCore.js");

const saved = {
  access_token: "a",
  refresh_token: "r",
  expires_at: 1_000,
  user: { id: "u1" },
};

test("tells the proxy's failures from the server's own answers", () => {
  for (const status of [502, 503, 504, 520, 530]) assert.equal(isGatewayFailure(status), true);
  for (const status of [200, 401, 404, 500, 501]) assert.equal(isGatewayFailure(status), false);
});

test("gives up a login only when the login service says that it is gone", () => {
  const renewal = "https://db.example/auth/v1/token?grant_type=refresh_token";
  const json = "application/json; charset=utf-8";

  assert.equal(isLoginUndecided(renewal, 400, json), false);
  for (const status of [401, 403, 404, 409, 429, 500, 502, 511, 530]) {
    assert.equal(isLoginUndecided(renewal, status, json), true);
  }
  assert.equal(isLoginUndecided(renewal, 400, "text/html"), true);
  assert.equal(isLoginUndecided(renewal, 400, null), true);
  assert.equal(isLoginUndecided(renewal, 200, json), false);
});

test("leaves every other request alone", () => {
  for (const url of [
    "https://db.example/auth/v1/token?grant_type=password",
    "https://db.example/auth/v1/user",
    "https://db.example/rest/v1/users?select=name",
  ]) {
    assert.equal(isLoginUndecided(url, 401, "application/json"), false);
  }
});

test("reads a stored session and rejects a damaged one", () => {
  assert.deepEqual(parseSavedSession(JSON.stringify(saved)), saved);
  assert.equal(parseSavedSession(null), null);
  assert.equal(parseSavedSession("null"), null);
  assert.equal(parseSavedSession("{broken"), null);
  assert.equal(parseSavedSession(JSON.stringify({ ...saved, user: {} })), null);
});

test("treats a session with no expiry as expired", () => {
  assert.equal(isSessionExpired(saved, 999_999), false);
  assert.equal(isSessionExpired(saved, 1_000_000), true);
  assert.equal(isSessionExpired({ ...saved, expires_at: undefined }, 1), true);
});

test("uses the saved login only when the server could not be reached", () => {
  assert.deepEqual(chooseSession({ kind: "unreachable" }, saved), { session: saved, offline: true });
  assert.deepEqual(chooseSession({ kind: "unreachable" }, null), { session: null, offline: false });
  // A login the server has rejected stays rejected, saved copy or not.
  assert.deepEqual(chooseSession({ kind: "none" }, saved), { session: null, offline: false });
  const fresh = { ...saved, access_token: "b" };
  assert.deepEqual(chooseSession({ kind: "session", session: fresh }, saved), {
    session: fresh,
    offline: false,
  });
});

test("reads saved rows of any age, but not empty or damaged ones", () => {
  const rows = { data: [{ id: 1 }], timestamp: 1 };
  assert.deepEqual(parseSavedRows(JSON.stringify(rows)), rows);
  assert.equal(parseSavedRows(JSON.stringify({ data: [], timestamp: 1 })), null);
  assert.equal(parseSavedRows(JSON.stringify({ data: null, timestamp: 1 })), null);
  assert.equal(parseSavedRows("{broken"), null);
  assert.equal(parseSavedRows(null), null);
});

test("never lets an empty download wipe a map that works", () => {
  assert.equal(mayReplaceRows([1], []), false);
  assert.equal(mayReplaceRows([1], [2]), true);
  assert.equal(mayReplaceRows([], []), true);
});

test("knows a download that is the same as the saved map", () => {
  const rows = [{ id: "a", geometry: { coordinates: [[1, 2]] } }, { id: "b", geometry: null }];
  assert.equal(isSameRows(rows, structuredClone(rows)), true);
  assert.equal(isSameRows(rows, rows.slice(1)), false);
  const moved = structuredClone(rows);
  moved[0].geometry.coordinates[0][0] = 1.0000001;
  assert.equal(isSameRows(rows, moved), false);
});
