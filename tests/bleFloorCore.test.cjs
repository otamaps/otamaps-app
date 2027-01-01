const assert = require("node:assert/strict");
const test = require("node:test");
const {
  averageReadings,
  countFloors,
  guessFloor,
  matchRoom,
  mergeRoomPrints,
  parseRoomPrints,
} = require("../.expo/ble-test-build/bleFloorCore.js");

const heard = (signals) =>
  Object.entries(signals).map(([id, rssi]) => ({ id, rssi, seenAt: 1_000 }));
/** The first character of a beacon's name is its floor. */
const floorOf = (id) => (/^\d/.test(id) ? id[0] : undefined);
const print = (roomId, floor, signals) => ({
  roomId,
  roomNumber: roomId.toUpperCase(),
  floor,
  heard: signals,
  recordedAt: "2026-12-24T10:00:00.000Z",
});

test("three beacons on a floor outweigh a louder one from another", () => {
  assert.equal(countFloors(heard({ "2a": -55, "1a": -62, "1b": -68, "1c": -72 }), floorOf), "1");
});

test("a floor does not win by the number of its beacons", () => {
  const signals = { "1a": -60, "1b": -64, "1c": -66 };
  for (const id of ["a", "b", "c", "d", "e", "f"]) signals[`2${id}`] = -80;
  assert.equal(countFloors(heard(signals), floorOf), "1");
});

test("beacons without a known floor have no say", () => {
  assert.equal(countFloors(heard({ x: -40 }), floorOf), null);
  assert.equal(countFloors(heard({ x: -40, "1a": -80 }), floorOf), "1");
  assert.equal(countFloors([], floorOf), null);
});

// Floor 2 has one beacon and floor 3 has many, so counting says 3 in both.
const downstairs = print("b201", "2", { "2a": -60, "3a": -70, "3b": -72, "3c": -75 });
const upstairs = print("b301", "3", { "2a": -78, "3a": -58, "3b": -62, "3c": -66 });

test("a recorded room tells the floor where counting cannot", () => {
  const now = heard({ "2a": -62, "3a": -71, "3b": -73, "3c": -74 });
  assert.equal(guessFloor(now, floorOf).floor, "3");
  const guess = guessFloor(now, floorOf, [downstairs, upstairs]);
  assert.equal(guess.floor, "2");
  assert.equal(guess.room.roomId, "b201");
});

test("a phone that hears everything worse still matches", () => {
  const now = heard({ "2a": -70, "3a": -80, "3b": -82, "3c": -85 });
  assert.equal(matchRoom(now, [downstairs, upstairs]).roomId, "b201");
});

test("a place like rooms on two floors is left to the count", () => {
  const now = heard({ "2a": -69, "3a": -64, "3b": -67, "3c": -70.5 });
  assert.equal(matchRoom(now, [downstairs, upstairs]), null);
  assert.deepEqual(guessFloor(now, floorOf, [downstairs, upstairs]), { floor: "3", room: null });
});

test("recordings from one floor alone are left to the count", () => {
  const now = heard({ "2a": -55, "2b": -60, "2c": -64, "3a": -80 });
  assert.equal(matchRoom(now, [upstairs]), null);
  assert.deepEqual(guessFloor(now, floorOf, [upstairs]), { floor: "2", room: null });
});

test("too few beacons, or none in common, match nothing", () => {
  assert.equal(matchRoom(heard({ "2a": -60, "3a": -70 }), [downstairs, upstairs]), null);
  assert.equal(matchRoom(heard({ "1a": -60, "1b": -70, "1c": -75 }), [downstairs, upstairs]), null);
});

test("a recording is the average of each beacon, to a tenth", () => {
  assert.deepEqual(
    averageReadings([
      { id: "a", rssi: -60 },
      { id: "a", rssi: -61 },
      { id: "a", rssi: -61 },
      { id: "b", rssi: -90 },
    ]),
    { a: -60.7, b: -90 }
  );
});

test("this phone's recording of a room replaces the shipped one", () => {
  const own = { ...downstairs, heard: { "2a": -50 } };
  assert.deepEqual(mergeRoomPrints([downstairs, upstairs], [own]), [upstairs, own]);
});

test("broken saved recordings are left out", () => {
  assert.deepEqual(parseRoomPrints(null), []);
  assert.deepEqual(parseRoomPrints("{"), []);
  assert.deepEqual(parseRoomPrints("{}"), []);
  assert.deepEqual(
    parseRoomPrints(JSON.stringify([downstairs, { roomId: "x" }, { ...upstairs, heard: { a: "loud" } }, null])),
    [downstairs]
  );
});
