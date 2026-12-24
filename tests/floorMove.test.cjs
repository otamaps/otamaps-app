const assert = require("node:assert/strict");
const { Buffer } = require("node:buffer");
const test = require("node:test");

const {
  flatFloor,
  hallLook,
  liftHeight,
  modelLook,
  moveTo,
  nextStage,
  pushedUp,
  resting,
  shownFloor,
} = require("../.expo/floor-move-test-build/floorMoveCore.js");
const {
  convexPieces,
  floorModel,
  lit,
  widened,
} = require("../.expo/floor-move-test-build/floorModelCore.js");
const { STOREY_M, toMetres } = require("../.expo/floor-move-test-build/piazzaCore.js");
const { theatreShapes } = require("../.expo/floor-move-test-build/theatreCore.js");
const { glbFromFaces } = require("../.expo/floor-move-test-build/glbCore.js");

const all = () => true;
const near = (actual, expected, slack = 0.01) =>
  assert.ok(Math.abs(actual - expected) < slack, `${actual} is not ${expected}`);
const area = (ring) =>
  Math.abs(
    ring.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = ring[(i + 1) % ring.length];
      return sum + x * nextY - nextX * y;
    }, 0) / 2,
  );
const covered = (pieces) => pieces.reduce((sum, piece) => sum + area(piece), 0);

/** Every stage of a change, from the tap to the rest. */
function played(from, to, hasModel = all) {
  const stages = [moveTo(resting(from, hasModel(from)), to, 40, hasModel)];
  while (stages.at(-1).stage !== "still") stages.push(nextStage(stages.at(-1)));
  return stages;
}
const names = (stages) => stages.map(({ stage }) => stage);

test("floor 1 lies on the ground and every other floor is a model above it", () => {
  assert.equal(resting(1, true).flat, true);
  assert.equal(resting(2, true).flat, false);
  assert.equal(modelLook(resting(1, true), 1).opacity, 0);
  assert.deepEqual([modelLook(resting(2, true), 2).up, modelLook(resting(2, true), 2).opacity], [STOREY_M, 1]);
  // Until it has a model, floor 2 has to make do with the ground.
  assert.equal(flatFloor(resting(2, false)), 2);
  assert.equal(modelLook(resting(2, false), 2).opacity, 0);
});

test("going up, the next floor comes down from above, and going down it lifts away", () => {
  const up = played(1, 2);
  assert.deepEqual(names(up), ["cover", "move", "still"]);
  assert.deepEqual(up.map((move) => modelLook(move, 2).up), [STOREY_M + 40, STOREY_M, STOREY_M]);
  assert.deepEqual(up.map((move) => modelLook(move, 2).opacity), [0, 1, 1]);

  const down = played(2, 1);
  assert.deepEqual(names(down), ["cover", "move", "land", "still"]);
  assert.deepEqual(down.map((move) => modelLook(move, 2).up).slice(0, 2), [STOREY_M, STOREY_M + 40]);
  assert.deepEqual(down.map((move) => modelLook(move, 2).opacity), [1, 0, 0, 0]);
});

test("nothing of floor 1 moves, on the way up or down", () => {
  for (const stages of [played(1, 2), played(2, 1), played(1, 3), played(4, 1)]) {
    for (const move of stages) {
      assert.equal(modelLook(move, 1).up, 0);
      assert.equal(hallLook(move).up, 0);
    }
  }
});

test("the hall is there all the way between floors 1 and 2, and only with floor 2 otherwise", () => {
  const opacity = (stages) => stages.map((move) => hallLook(move).opacity);
  assert.deepEqual(opacity(played(1, 2)), [1, 1, 1]);
  // The flat layers have taken over by the end.
  assert.deepEqual(opacity(played(2, 1)), [1, 1, 1, 0]);
  assert.deepEqual(opacity(played(2, 3)), [1, 0, 0]);
  assert.deepEqual(opacity(played(3, 2)), [0, 1, 1]);
  assert.deepEqual(opacity(played(3, 4)), [0, 0, 0]);
  assert.equal(hallLook(resting(2, false)).opacity, 0, "the flat floor has its own");
});

test("names and pins wait until the floor is in its place", () => {
  assert.deepEqual(played(1, 2).map(shownFloor), [null, null, 2]);
  assert.deepEqual(played(3, 1).map(shownFloor), [null, null, 1, 1]);
});

test("the flat layers go once the model covers them, and are back before it leaves", () => {
  assert.deepEqual(played(1, 2).map(flatFloor), [1, null, null]);
  assert.deepEqual(played(2, 1).map(flatFloor), [null, null, 1, 1]);
});

test("a change goes on from where the one before it had got to", () => {
  const moving = nextStage(moveTo(resting(1, true), 2, 40, all));
  const third = moveTo(moving, 3, 40, all);
  assert.deepEqual([third.stage, third.from, third.to], ["move", 2, 3]);
  assert.deepEqual([modelLook(third, 2).opacity, modelLook(third, 3).opacity], [0, 1]);
  // Back again before anything had moved.
  const covering = moveTo(resting(1, true), 2, 40, all);
  assert.deepEqual(moveTo(covering, 1, 40, all), resting(1, true, 40));
  assert.equal(moveTo(covering, 3, 40, all).to, 3);
  assert.equal(moveTo(moving, 2, 40, all), moving, "the same floor again is no change");
});

test("changes at once without a model, or when motion is to be reduced", () => {
  const onlyFirst = (floor) => floor === 1;
  assert.deepEqual(moveTo(resting(1, true), 2, 40, onlyFirst), resting(2, false, 40));
  assert.deepEqual(moveTo(resting(1, true), 2, 40, all, false), resting(2, true, 40));
  // The model of the floor you are on is ready at last.
  const late = moveTo(resting(2, false), 2, 0, all);
  assert.equal(late.stage, "land");
  assert.equal(modelLook(late, 2).opacity, 1);
  assert.deepEqual(nextStage(late), resting(2, true));
});

test("lifts a floor as far on the screen at every zoom, within reason", () => {
  near(liftHeight(17.6), 36);
  near(liftHeight(18.6), 18);
  assert.equal(liftHeight(12), 140);
  assert.equal(liftHeight(24), 2.5);
});

test("pushes a pin up with the floor it stands on", () => {
  assert.deepEqual(pushedUp(0, 35, 4), [0, 4]);
  const from = (expression) => expression.at(-1)[1][1];
  near(from(pushedUp(STOREY_M, 0)), 0);
  assert.ok(from(pushedUp(STOREY_M, 35)) < 0);
  assert.ok(from(pushedUp(STOREY_M, 60)) < from(pushedUp(STOREY_M, 35)), "further the flatter you look");
  near(from(pushedUp(STOREY_M, 35, 4)) - from(pushedUp(STOREY_M, 35)), 4);
});

test("cuts any shape into pieces that cover it exactly", () => {
  const square = [[0, 0], [8, 0], [8, 8], [0, 8], [0, 0]];
  assert.equal(convexPieces([square]).length, 1);
  const bent = [[0, 0], [8, 0], [8, 3], [3, 3], [3, 8], [0, 8], [0, 0]];
  near(covered(convexPieces([bent])), 39);
  near(covered(convexPieces([[...bent].reverse()])), 39);
  const hole = [[2, 2], [2, 5], [5, 5], [5, 2], [2, 2]];
  near(covered(convexPieces([square, hole])), 55, 0.05);
  assert.deepEqual(convexPieces([[[0, 0], [1, 1], [0, 0]]]), []);
});

test("cuts out a hole that touches the edge, whichever way its corners were rounded", () => {
  // Piazza's pit in its deck, from the map. Half of it was filled in on the phone.
  const deck = [[-8.68117, 8.29595], [-6.30735, -5.45354], [7.7759, -3.0769], [5.41361, 10.68447]];
  const pit = [[-6.79383, 3.23998], [5.32528, 5.29046], [6.79076, -3.24315], [-5.32221, -5.28729]];
  for (let i = 0; i < 400; i++) {
    const shift = (ring, seed) =>
      ring.map(([x, y], k) => [
        x + Math.sin(i * 12.9 + k * 78.2 + seed) * 1e-5,
        y + Math.sin(i * 4.1 + k * 37.7 + seed) * 1e-5,
      ]);
    const rings = [shift(deck, 1), shift(pit, 2)];
    near(covered(convexPieces(rings)), area(rings[0]) - area(rings[1]), 0.05);
  }
});

test("moves every side of an outline out by the same distance", () => {
  const wide = widened([[0, 0], [8, 0], [8, 6], [0, 6]], 0.5);
  near(area(wide), 9 * 7);
  near(area(widened([[0, 0], [8, 0], [8, 6], [0, 6]], -0.5)), 7 * 5);
});

test("a wall is lit from the south and from above", () => {
  const brightness = (hex) => parseInt(hex.slice(1, 3), 16);
  const [top, south, north] = [[0, 0, 1], [0, -1, 0], [0, 1, 0]].map((facing) =>
    brightness(lit("#A0A0A0", facing)),
  );
  assert.ok(south > north, "the light stands in the south");
  assert.ok(top > north);
});

/** A palette in which every colour says where it is used. */
const names16 = (n) => `#${n.toString(16).padStart(6, "0")}`;
const palette = new Proxy(
  { floors: Object.fromEntries([0, 1, 2, 3, 4].map((n) => [n, { room: names16(100 + n), hall: names16(200 + n) }])) },
  {
    get: (target, name) =>
      name === "night" ? { colour: "#000000", share: 0 } : (target[name] ?? "#808080"),
  },
);
const heights = (model) => {
  const values = model.faces.flatMap(({ corners }) => corners.map(([, , up]) => up));
  return [Math.min(...values), Math.max(...values)];
};
const PER_LNG = 111_320 * Math.cos((60.184 * Math.PI) / 180);
/** A rectangle in metres from a place in the school. */
const rect = (west, south, east, north, [lng, lat] = [24.8174, 60.184]) => ({
  type: "Polygon",
  coordinates: [
    [[west, south], [east, south], [east, north], [west, north], [west, south]].map(([x, y]) => [
      lng + x / PER_LNG,
      lat + y / 111_320,
    ]),
  ],
});
const room = (title, floor, geometry) => ({ id: title, title, room_number: null, color: null, floor, geometry });

test("stands a raised floor down to the ground, and floor 1 on a thin slab", () => {
  const walls = [1, 3].map((floor) => ({
    id: `wall-${floor}`,
    type: "wall",
    floor,
    geometry: rect(0, 0, 6, 0.3),
  }));
  const [first] = heights(floorModel(1, [], walls, undefined, palette));
  const [third, top] = heights(floorModel(3, [], walls, undefined, palette));
  near(first, -0.5);
  near(third, -STOREY_M);
  near(top, 1.2);
  assert.equal(floorModel(7, [], [], undefined, palette), null);
});

test("cuts everything to the area when only a part of a floor is asked for", () => {
  const area = rect(0, 0, 10, 10).coordinates[0].slice(0, -1);
  const rooms = [room("1101", 1, rect(5, 5, 30, 8)), room("1102", 1, rect(20, 20, 30, 30))];
  const model = floorModel(1, rooms, [], undefined, palette, area);
  const corner = toMetres(model.anchor, area[0]);
  assert.ok(model.faces.length > 0);
  for (const { corners } of model.faces) {
    for (const [x, y, up] of corners) {
      assert.ok(x > corner[0] - 0.01 && x < corner[0] + 10.01, `${x}`);
      assert.ok(y > corner[1] - 0.01 && y < corner[1] + 10.01, `${y}`);
      assert.ok(up >= 0, "with nothing under it");
    }
  }
});

test("a face you can see through is drawn after those you cannot", () => {
  const face = (opacity) => ({
    corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
    colours: Array(4).fill("#ffffff"),
    opacity,
  });
  const file = Buffer.from(glbFromFaces([face(0.5), face()]));
  const json = JSON.parse(file.toString("ascii", 20, 20 + file.readUInt32LE(12)));
  assert.deepEqual(json.materials.map(({ alphaMode }) => alphaMode), ["OPAQUE", "BLEND"]);
  assert.deepEqual(json.meshes[0].primitives.map(({ indices }) => json.accessors[indices].count), [6, 6]);
  const colours = json.bufferViews[1].byteOffset + 28 + file.readUInt32LE(12);
  assert.equal(file.readFloatLE(colours + 12), 1);
  assert.equal(file.readFloatLE(colours + 4 * 16 + 12), 0.5);
});

const OTASALI = room("Otasali", 1, rect(0, 0, 18.4, 21.8));
const inRoom = (shape) =>
  shape.geometry.coordinates[0].map(([lng, lat]) => [(lng - 24.8174) * PER_LNG, (lat - 60.184) * 111_320]);
const ofKind = (shapes, ...kinds) => shapes.filter(({ properties }) => kinds.includes(properties.kind));
const reach = (shapes, axis) => {
  const values = shapes.flatMap(inRoom).map((point) => point[axis]);
  return [Math.min(...values), Math.max(...values)];
};
const SEATS = ["seatRed", "seatOrange", "seatPlum"];

test("furnishes Otasali only, on its own floor", () => {
  assert.deepEqual(theatreShapes(2, [OTASALI]), []);
  assert.deepEqual(theatreShapes(null, [OTASALI]), []);
  assert.deepEqual(theatreShapes(1, [room("Fysiikka", 1, OTASALI.geometry)]), []);
  assert.deepEqual(theatreShapes(1, [room("Otasali", 1, rect(0, 0, 3, 3))]), [], "too small");
  assert.deepEqual(theatreShapes(1, [room("Otasali", 1, null)]), []);
});

test("keeps everything in Otasali inside its walls, whichever corner its outline starts from", () => {
  const [ring] = OTASALI.geometry.coordinates;
  const corners = ring.slice(0, -1);
  const turned = [...corners.slice(2), ...corners.slice(0, 2)];
  for (const points of [corners, turned, [...corners].reverse()]) {
    const geometry = { type: "Polygon", coordinates: [[...points, points[0]]] };
    const shapes = theatreShapes(1, [room("Otasali", 1, geometry)]);
    assert.ok(shapes.length > 500);
    const [west, east] = reach(shapes, 0);
    const [south, north] = reach(shapes, 1);
    assert.ok(west > 0 && east < 18.4 && south > 0 && north < 21.8);
    // The stage is in the north, and the seats fill the south.
    assert.ok(reach(ofKind(shapes, ...SEATS), 1)[1] < 16);
  }
});

test("climbs thirteen rows from the stage to the control desk", () => {
  const shapes = theatreShapes(1, [OTASALI]);
  const seats = ofKind(shapes, ...SEATS);
  const rows = new Map();
  for (const seat of seats) {
    const { base } = seat.properties;
    rows.set(base, [...(rows.get(base) ?? []), seat]);
  }
  assert.equal(rows.size, 13);
  const byHeight = [...rows.entries()].sort(([a], [b]) => a - b).map(([, row]) => reach(row, 1)[1]);
  assert.deepEqual(byHeight, [...byHeight].sort((a, b) => b - a), "each further from the stage");
  assert.deepEqual([...new Set(seats.map(({ properties }) => properties.kind))].sort(), [...SEATS].sort());

  const desk = ofKind(shapes, "desk");
  assert.equal(desk.length, 1);
  assert.ok(reach(desk, 1)[1] < Math.min(...byHeight), "behind the last row");
  const width = ([low, high]) => high - low;
  const share = width(reach(desk, 0)) / width(reach(seats, 0));
  assert.ok(share > 0.3 && share < 0.4, `${share} of the row`);
  const middle = ([low, high]) => (low + high) / 2;
  near(middle(reach(desk, 0)), 9.2);
  assert.ok(ofKind(shapes, "screen", "mixer").every(({ properties }) => properties.base >= desk[0].properties.height));
});
