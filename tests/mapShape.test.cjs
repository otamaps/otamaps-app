const assert = require("node:assert/strict");
const test = require("node:test");
const { labelShift, ringCentre } = require("../.expo/map-shape-test-build/mapShapeCore.js");

const LAT = 60.184;
const LNG = 24.818;
const PER_LAT = 111_320;
const PER_LNG = PER_LAT * Math.cos((LAT * Math.PI) / 180);
/** A ring from corners in metres. */
const ring = (...corners) => corners.map(([x, y]) => [LNG + x / PER_LNG, LAT + y / PER_LAT]);
const metres = ([lng, lat]) => [(lng - LNG) * PER_LNG, (lat - LAT) * PER_LAT];
const near = (actual, expected, slack = 0.02) =>
  actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < slack, `${actual} != ${expected}`));
const square = ring([0, 0], [10, 0], [10, 8], [0, 8], [0, 0]);

test("the middle does not move with extra corners on one wall", () => {
  near(metres(ringCentre(square)), [5, 4]);
  near(metres(ringCentre(ring([0, 0], [2, 0], [4, 0], [6, 0], [10, 0], [10, 8], [0, 8], [0, 0]))), [5, 4]);
});

test("a label steps away from the face beside it, with south up on the screen", () => {
  const [label, north, south, far] = ring([0, 0], [0, 2], [0, -2], [9, 0]);
  assert.equal(labelShift(label, [], 4), "none");
  assert.equal(labelShift(label, [far], 4), "none");
  assert.equal(labelShift(label, [label], 4), "up");
  assert.equal(labelShift(label, [north, far], 4), "up");
  assert.equal(labelShift(label, [south], 4), "down");
});

test("broken outlines give nothing instead of throwing", () => {
  for (const bad of [null, undefined, "x", [], [["a", 1]]]) assert.equal(ringCentre(bad), null);
  near(metres(ringCentre(ring([2, 3]))), [2, 3]);
});
