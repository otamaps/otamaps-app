const assert = require("node:assert/strict");
const test = require("node:test");
const {
  MAX_WATCHED_ROOMS,
  beaconMinor,
  beaconsToWatch,
} = require("../.expo/beacon-wake-test-build/beaconWakeCore.js");

// About five metres apart, in a corridor.
const beacon = (number, step, floor = "1") => ({
  ble_id: String(number),
  x: 24.82 + step * 0.00009,
  y: 60.18,
  floor,
});

test("takes the room number as the minor, and nothing else", () => {
  assert.equal(beaconMinor("214"), 214);
  for (const id of ["", "0", "none", "test1", "2.5", "-3", "65535", "99999"]) {
    assert.equal(beaconMinor(id), null, id);
  }
});

test("watches the beacon that is heard and the nearest ones", () => {
  const corridor = Array.from({ length: 40 }, (_, i) => beacon(101 + i, i));
  const watched = beaconsToWatch(corridor, "120");
  assert.equal(watched.length, MAX_WATCHED_ROOMS);
  assert.deepEqual(watched, Array.from({ length: MAX_WATCHED_ROOMS }, (_, i) => 111 + i));
});

test("prefers the same floor, but not over the whole building", () => {
  const catalog = [
    beacon(101, 0),
    beacon(102, 3),
    beacon(201, 0, "2"),
    beacon(130, 30),
    ...Array.from({ length: 16 }, (_, i) => beacon(140 + i, 1)),
  ];
  const watched = beaconsToWatch(catalog, "101");
  assert.ok(watched.includes(102));
  assert.ok(watched.includes(201) && !watched.includes(130));
});

test("watches no single room before a place is known", () => {
  assert.deepEqual(beaconsToWatch([beacon(101, 0)], null), []);
  assert.deepEqual(beaconsToWatch([beacon(101, 0)], "999"), []);
});

test("leaves out beacons without a usable number or place", () => {
  const broken = { ...beacon(103, 1), x: Number.NaN };
  assert.deepEqual(beaconsToWatch([beacon(101, 0), beacon("test1", 0), broken], "101"), [101]);
});
