const assert = require("node:assert/strict");
const test = require("node:test");
const { clippedPolygon, labelShift, ringCentre } = require("../.expo/map-shape-test-build/mapShapeCore.js");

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

test("keeps the part of a shape that lies inside an area", () => {
  const area = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const box = (west, south, east, north) => [[west, south], [east, south], [east, north], [west, north], [west, south]];
  const reach = ([outline]) => [0, 1].map((axis) => {
    const values = outline.map((point) => point[axis]);
    return [Math.min(...values), Math.max(...values)];
  });
  assert.deepEqual(reach(clippedPolygon([box(5, 5, 20, 8)], area)), [[5, 10], [5, 8]]);
  assert.deepEqual(reach(clippedPolygon([box(-5, -5, 20, 20)], [...area].reverse())), [[0, 10], [0, 10]]);
  assert.equal(clippedPolygon([box(12, 0, 20, 8)], area), null);
  // A hole goes with the shape it is in, unless none of it is left.
  assert.equal(clippedPolygon([box(1, 1, 20, 9), box(2, 2, 3, 3)], area).length, 2);
  assert.equal(clippedPolygon([box(1, 1, 20, 9), box(12, 2, 13, 3)], area).length, 1);
});
