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
const {
  LEAST_DRAWN_M2,
  theatreShapes,
  theatreWalls,
  withTheatreStore,
} = require("../.expo/floor-move-test-build/theatreCore.js");
const { drawnWalls, frontShapes } = require("../.expo/floor-move-test-build/roomFrontCore.js");
const {
  colourOfRoom,
  groundPieces,
  markedColourOfRoom,
} = require("../.expo/floor-move-test-build/floorColourCore.js");
const {
  courtFaces,
  courtShapes,
  LINE_BLUR_M,
  sportsHall,
} = require("../.expo/floor-move-test-build/sportsHallCore.js");
const { stairsDown } = require("../.expo/floor-move-test-build/stairsDownCore.js");
const { spiralStairs } = require("../.expo/floor-move-test-build/spiralStairsCore.js");
const { barFaces, halfOf, postFaces } = require("../.expo/floor-move-test-build/barCore.js");
const { studioShapes, studioWalls } = require("../.expo/floor-move-test-build/studioCore.js");
const { libraryShapes } = require("../.expo/floor-move-test-build/libraryCore.js");
const { entrance } = require("../.expo/floor-move-test-build/entranceCore.js");
const { cornerShapes } = require("../.expo/floor-move-test-build/temenurkkaCore.js");
const { withAddedRooms } = require("../.expo/floor-move-test-build/addedRoomsCore.js");
const { without } = require("../.expo/floor-move-test-build/wallCutCore.js");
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

test("splits a model with more corners than the map can count in one part", () => {
  const face = (at, opacity) => ({
    corners: [[at, 0, 0], [at + 1, 0, 0], [at + 1, 1, 0], [at, 1, 0]],
    colours: Array(4).fill("#ffffff"),
    opacity,
  });
  const faces = Array.from({ length: 20000 }, (_, i) => face(i));
  const file = Buffer.from(glbFromFaces([...faces, face(-1, 0.5)]));
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.toString("ascii", 20, 20 + jsonLength));
  const { primitives } = json.meshes[0];
  assert.equal(primitives.length, 3);
  assert.deepEqual(primitives.map(({ material }) => json.materials[material].alphaMode), ["OPAQUE", "OPAQUE", "BLEND"]);
  let corners = 0;
  for (const { attributes, indices } of primitives) {
    const [position, index] = [json.accessors[attributes.POSITION], json.accessors[indices]];
    assert.ok(position.count < 65536);
    assert.equal(json.accessors[attributes.COLOR_0].count, position.count);
    corners += position.count;
    // Every corner a part names is its own, and is where the part says it is.
    const start = 28 + jsonLength;
    const view = (accessor) => start + json.bufferViews[accessor.bufferView].byteOffset + accessor.byteOffset;
    for (let i = 0; i < index.count; i++) {
      const vertex = file.readUInt32LE(view(index) + i * 4);
      assert.ok(vertex < position.count);
      const east = file.readFloatLE(view(position) + vertex * 12);
      assert.ok(east >= position.min[0] && east <= position.max[0]);
    }
  }
  assert.equal(corners, 80004);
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

  // Or by as much as each of its corners says.
  const soft = Buffer.from(glbFromFaces([face([0, 0, 1, 1])]));
  const softJson = JSON.parse(soft.toString("ascii", 20, 20 + soft.readUInt32LE(12)));
  assert.equal(softJson.materials[softJson.meshes[0].primitives[0].material].alphaMode, "BLEND");
  const start = softJson.bufferViews[1].byteOffset + 28 + soft.readUInt32LE(12);
  assert.deepEqual([0, 1, 2, 3].map((corner) => soft.readFloatLE(start + corner * 16 + 12)), [0, 0, 1, 1]);
});

test("draws no wall where an outline runs back along itself", () => {
  // A wall with a bay in its northern side that something was cut across.
  const at = ([x, y]) => [24.8174 + x / PER_LNG, 60.184 + y / 111_320];
  const outline = [[0, 0], [10, 0], [10, 4], [0, 4], [0, 3], [3, 3], [3, 4], [7, 4], [7, 3], [0, 3], [0, 0]];
  const wall = { id: "bay", type: "wall", floor: 1, geometry: { type: "Polygon", coordinates: [outline.map(at)] } };
  const { anchor, faces } = floorModel(1, [], [wall], undefined, palette);
  const y = toMetres(anchor, at([0, 4]))[1];
  const northern = faces.filter(({ corners }) => corners.every((corner) => Math.abs(corner[1] - y) < 0.01));
  assert.equal(northern.length, 1);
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
/** The short hallway's floor, and the wall as tall as the editor's that shuts it off. */
const isBackstage = ({ properties: { kind, height } }) =>
  kind === "floor" || (kind === "black" && height === 1.2);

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
    const all = theatreShapes(1, [room("Otasali", 1, geometry)]);
    // The doors and sofas are in the hallways, and what is behind the stage has a test of its own.
    const shapes = all.filter(
      (shape) => !isBackstage(shape) && !/^(door|hallwaySofa)/.test(shape.properties.kind),
    );
    assert.equal(ofKind(all, "door").length, 10, "four double doors and two single ones");
    assert.ok(shapes.length > 500);
    const [west, east] = reach(shapes, 0);
    const [south, north] = reach(shapes, 1);
    assert.ok(west > 0 && east < 18.4 && south > 0 && north < 21.8);
    // The stage is in the north, and the seats fill the south.
    assert.ok(reach(ofKind(shapes, ...SEATS), 1)[1] < 16);
  }
});

test("climbs thirteen rows of twenty-five from the stage to the control desk", () => {
  const shapes = theatreShapes(1, [OTASALI]);
  const seats = ofKind(shapes, ...SEATS);
  const rows = new Map();
  for (const seat of seats) {
    const { base } = seat.properties;
    rows.set(base, [...(rows.get(base) ?? []), seat]);
  }
  assert.equal(rows.size, 13);
  // Each seat is two blocks, what you sit on and what you lean on.
  for (const row of rows.values()) assert.equal(row.length, 2 * 25);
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
  near(middle(reach(desk, 0)), middle(reach(seats, 0)));
  assert.ok(ofKind(shapes, "screen", "mixer").every(({ properties }) => properties.base >= desk[0].properties.height));
});

test("leaves a way behind the stairs, on the audience's left, to a door in the back wall", () => {
  const shapes = theatreShapes(1, [OTASALI]);
  // The audience looks north, so its left is the west, and the back wall is the southern one.
  const [door] = ofKind(shapes, "door").filter((shape) => reach([shape], 1)[0] < -0.5);
  const [doorWest, doorEast] = reach([door], 0);
  // It opens into the hallway, clear of the short wall there.
  assert.ok(reach([door], 1)[1] < 0 && doorWest > 1);
  const inTheWay = shapes.filter((shape) => {
    const [west, east] = reach([shape], 0);
    const [south, north] = reach([shape], 1);
    const isDoor = shape.properties.kind.startsWith("door");
    return !isDoor && west < 1.55 && east > 0.3 && north > 0 && south < 14;
  });
  assert.deepEqual(inTheWay, []);
  assert.ok(doorEast < 1.6);
});

/** Where a wall comes out black and where it does not, across and along Otasali. */
const partsOf = (wall) =>
  theatreWalls(1, [OTASALI])(wall.coordinates).map(({ rings, black }) => {
    const shape = [{ geometry: { coordinates: rings } }];
    return { black, across: reach(shape, 0), along: reach(shape, 1) };
  });
/** The stage's wall is the northern one, and the store and its hallway lie behind it. */
const STAGE = 21.8;

test("keeps both of Otasali's doors in the side hallway clear of the curtains, and only the main one open", () => {
  const shapes = theatreShapes(1, [OTASALI]);
  const leaves = ofKind(shapes, "door")
    .filter((shape) => reach([shape], 0)[0] > 18.3 && reach([shape], 1)[1] < STAGE)
    .sort((a, b) => reach([a], 1)[0] - reach([b], 1)[0]);
  assert.equal(leaves.length, 4);
  // An open half stands out into the hallway. The stage's wall is north, and so the main door is first.
  assert.deepEqual(leaves.map((leaf) => reach([leaf], 0)[1] > 19), [true, true, false, false]);
  for (const pair of [leaves.slice(0, 2), leaves.slice(2)]) {
    const [first, second] = pair.map((leaf) => reach([leaf], 1));
    // What the frame leaves of a doorway of 1.8 metres, and a gap at both ends when it is shut.
    near(second[1] - first[0], 1.605, 0.02);
    const hanging = ofKind(shapes, "black").filter((shape) => {
      const [south, north] = reach([shape], 1);
      return reach([shape], 0)[1] > 17.9 && south < second[1] - 0.01 && north > first[0] + 0.01;
    });
    assert.deepEqual(hanging, []);
  }
});

test("makes the walls of the black rooms black, but not on the side of the WC or the yard", () => {
  // Towards the hallways, both sides are.
  for (const wall of [rect(18.3, -0.1, 18.5, 21.9), rect(-0.1, -0.1, 18.5, 0.1)]) {
    const light = partsOf(wall).filter(({ black }) => !black);
    // All that is left is the end of the back wall, past the corner with the WC.
    for (const { across } of light) assert.ok(across[1] < 0.01, `light at ${across}`);
  }
  // Between Otasali and music room 1504 too.
  assert.ok(partsOf(rect(0.1, STAGE - 0.1, 14.5, STAGE + 0.1)).every(({ black }) => black));
  // Otasali's and the music room's towards the yard, and the music room's northern one.
  for (const [wall, isInside] of [
    [rect(-0.1, -0.1, 0.1, 21.9), ({ across }) => across[0] > -0.01],
    [rect(-0.1, STAGE + 0.1, 0.1, STAGE + 7.76), ({ across }) => across[0] > -0.01],
    [rect(-0.1, STAGE + 7.51, 14.6, STAGE + 7.76), ({ along }) => along[1] < STAGE + 7.65],
  ]) {
    const parts = partsOf(wall);
    for (const black of [true, false]) assert.ok(parts.some((part) => part.black === black));
    assert.ok(parts.filter(({ black }) => black).every(isInside));
  }
  // The store's ends the side hallway, and is light there but not in the short hallway beside it.
  const storeWall = partsOf(rect(14.6, STAGE + 2.46, 21.7, STAGE + 2.77));
  assert.ok(storeWall.some(({ black }) => !black));
  for (const { black, across, along } of storeWall) {
    if (!black) assert.ok(across[0] > 18.5 && along[1] < STAGE + 2.63, `light at ${across}, ${along}`);
    else if (across[0] > 18.5) assert.ok(along[0] > STAGE + 2.61, `black at ${across}, ${along}`);
  }
  // The doors are cut out: two double ones in the hallway's wall, one behind the stage.
  const gaps = (wall, axis) => {
    const pieces = partsOf(wall)
      .filter(({ black }) => black)
      .map((part) => part[axis])
      .sort((a, b) => a[0] - b[0]);
    return pieces.slice(1).map(([from], i) => from - pieces[i][1]).filter((gap) => gap > 0.01);
  };
  for (const [wall, axis, widths] of [
    [rect(18.3, -0.1, 18.5, 21.9), "along", [1.8, 1.8]],
    [rect(-0.1, STAGE - 0.1, 18.5, STAGE + 0.1), "across", [1.8]],
    [rect(-0.1, -0.1, 18.5, 0.1), "across", [0.8]],
    [rect(-0.1, -0.1, 0.1, 21.9), "along", []],
  ]) {
    const found = gaps(wall, axis);
    assert.equal(found.length, widths.length);
    found.forEach((gap, i) => near(gap, widths[i]));
  }
  // A wall somewhere else stays whole and light, and so does every wall on another floor.
  const { coordinates } = rect(30, 0, 30.2, 8);
  assert.deepEqual(theatreWalls(1, [OTASALI])(coordinates), [{ rings: coordinates, black: false }]);
  const other = rect(-0.2, -0.1, 18.6, 0.1).coordinates;
  assert.deepEqual(theatreWalls(2, [OTASALI])(other), [{ rings: other, black: false }]);
});

test("shuts the short hallway off with a door of which only the right half is open", () => {
  const shapes = theatreShapes(1, [OTASALI]);
  const inWall = (shape) => {
    return reach([shape], 0)[0] > 18.3 && reach([shape], 1)[0] > STAGE + 0.05;
  };
  const doors = ofKind(shapes, "door").filter(inWall).map((leaf) => [reach([leaf], 0), reach([leaf], 1)]);
  assert.equal(doors.length, 2);
  // From the side hallway you look west, so the right half is the northern one.
  const [shut, open] = doors.sort((a, b) => a[1][0] - b[1][0]);
  assert.ok(shut[0][1] - shut[0][0] < 0.1 && shut[1][1] - shut[1][0] > 0.7);
  assert.ok(open[0][1] - open[0][0] > 0.7 && open[1][1] - open[1][0] < 0.1);
  // The wall fills the rest, from Otasali's corner to the store.
  const walls = shapes.filter((shape) => isBackstage(shape) && shape.properties.kind === "black");
  const along = walls.map((wall) => reach([wall], 1)).sort((a, b) => a[0] - b[0]);
  assert.equal(along.length, 2);
  near(along[0][0], STAGE);
  near(along[1][0] - along[0][1], 1.7);
  near(along[1][1], STAGE + 2.62);
});

test("gives every door a frame and each half of it a handle on both sides, and no window", () => {
  const shapes = theatreShapes(1, [OTASALI]);
  // Four double doors and two single ones: two sides and a top each.
  assert.equal(ofKind(shapes, "doorFrame").length, 6 * 3);
  const kinds = shapes.map(({ properties }) => properties.kind).filter((kind) => kind.startsWith("door"));
  assert.deepEqual([...new Set(kinds)].sort(), ["door", "doorFrame", "doorHandle", "doorName"]);
  const handles = ofKind(shapes, "doorHandle");
  for (const leaf of ofKind(shapes, "door")) {
    const [x, y] = [reach([leaf], 0), reach([leaf], 1)];
    const thin = x[1] - x[0] < y[1] - y[0] ? 0 : 1;
    const [low, high] = reach([leaf], thin);
    const on = handles.filter((shape) => {
      const [west, east] = reach([shape], 0);
      const [south, north] = reach([shape], 1);
      return west < x[1] && east > x[0] && south < y[1] && north > y[0];
    });
    // A plate and a lever on each side, which stick out of it, or they would not show.
    assert.equal(on.length, 4);
    assert.equal(on.filter((part) => reach([part], thin)[0] < low - 0.009).length, 2);
    assert.equal(on.filter((part) => reach([part], thin)[1] > high + 0.009).length, 2);
    for (const { properties } of on) assert.ok(properties.height < leaf.properties.height);
  }
});

test("writes OTASALI upwards on the main door's left half, along its outer edge", () => {
  const shapes = theatreShapes(1, [OTASALI]);
  // From the hallway you look west, so the left half is the southern one. Open, its outside faces south.
  const [leaf] = ofKind(shapes, "door")
    .filter((shape) => reach([shape], 0)[1] > 19 && reach([shape], 1)[1] < STAGE)
    .sort((a, b) => reach([a], 1)[0] - reach([b], 1)[0]);
  const [hinge, edge] = reach([leaf], 0);
  const [face] = reach([leaf], 1);
  const name = ofKind(shapes, "doorName");
  const seen = name.flatMap(inRoom).filter(([, y]) => y < face - 0.005);
  assert.equal(seen.length, 2 * name.length, "every stroke sticks out of the outside");
  for (const [x] of seen) assert.ok(x > hinge && x < hinge + (edge - hinge) / 3);
  // The O at the bottom starts with five dots above each other, and the I at the top is seven.
  const bases = name.map(({ properties }) => properties.base);
  assert.equal(bases.filter((base) => base === Math.min(...bases)).length, 5);
  assert.equal(bases.filter((base) => base === Math.max(...bases)).length, 7);
  assert.ok(name.every(({ properties }) => properties.height < leaf.properties.height));
});

test("puts three sofas along the hallway, across from Otasali", () => {
  const sofas = ofKind(theatreShapes(1, [OTASALI]), "hallwaySofa");
  assert.equal(sofas.length, 3);
  const [west, east] = reach(sofas, 0);
  // There is room to walk between them and the main door when it is open.
  assert.ok(west > 18.4 + 2.4 && east < 18.4 + 3.6);
  // From Temenurkka in the south you pass all three before you are at the main door.
  const [south, north] = reach(sofas, 1);
  const [name] = [reach(ofKind(theatreShapes(1, [OTASALI]), "doorName"), 1)];
  assert.ok(south > 3 && north < name[0] - 1.5, `${south} to ${north}, and the door from ${name[0]}`);
  // One after another, with a gap that you can sit down between.
  const each = sofas.map((sofa) => reach([sofa], 1)).sort(([a], [b]) => a - b);
  for (const [i, [from]] of each.slice(1).entries()) near(from - each[i][1], 0.8);
});

test("fills the hall inside the main entrance, and only where Piazza is", () => {
  // The glass wall's own corner, which everything is measured from.
  const corner = [24.81917156, 60.18413711];
  const piazza = room("Piazza", 1, rect(-5, -35, 9, -20, corner));
  const { shapes, facesFrom } = entrance(1, [piazza]);
  for (const shape of shapes) {
    const covers = area(inRoom(shape).slice(0, -1));
    assert.ok(covers > LEAST_DRAWN_M2, `${shape.properties.kind} covers ${covers}`);
  }
  const middles = (kind) =>
    ofKind(shapes, kind).map((shape) => {
      const points = shape.geometry.coordinates[0].slice(0, -1).map((at) => toMetres(corner, at));
      return [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
    });
  // You can walk between any two tables, and they are taller than those you sit at.
  const tables = middles("standingTable");
  assert.equal(tables.length, 8);
  tables.forEach((a, i) => {
    for (const b of tables.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 1.5);
  });
  assert.ok(ofKind(shapes, "standingTable")[0].properties.height > 0.34 * 1.8);
  // As you come in, facing south, the swings are to your left. Most of the tables are not.
  const [mat] = middles("swingMat");
  assert.equal(tables.filter(([east]) => east > 5).length, 3);
  assert.ok(mat[0] > 5);
  assert.equal(ofKind(shapes, "swingSeat").length, 2 * 6);
  // The benches are spread evenly from one wall to the other.
  const benches = middles("bench");
  assert.equal(benches.length, 4);
  assert.equal(ofKind(shapes, "benchBack").length, 4);
  const steps = benches.slice(1).map(([x, y], i) => Math.hypot(x - benches[i][0], y - benches[i][1]));
  for (const step of steps) near(step, steps[0], 0.05);
  // The pool table is past the swings, with room to play between it and the WC.
  const [cloth] = middles("poolCloth");
  assert.ok(cloth[0] - mat[0] > 1.75 + 0.7 + 1.5 && cloth[0] < 13.5, `${cloth}`);
  assert.equal(ofKind(shapes, "poolPocket").length, 6);
  // Two coat racks on each side of the entrance, which is between -7.4 and -0.1 along
  // the wall, longer inwards than along it, and with room to walk past the swings. The
  // western ones go on to the end of Harrin koppi.
  const hooks = middles("coatHook");
  const [western, eastern] = [hooks.filter(([east]) => east < -7.4), hooks.filter(([east]) => east > 0.2)];
  assert.equal(western.length + eastern.length, hooks.length);
  assert.equal(eastern.length, 2 * 7);
  assert.ok(western.length > 2 * eastern.length);
  // Two groups of lockers with a gap, by the pillar at the other end of the hall.
  const lockers = middles("redLocker");
  assert.equal(lockers.length, 2);
  assert.equal(ofKind(shapes, "redLockerEdge").length, 2 * 9);
  const apart = Math.hypot(lockers[1][0] - lockers[0][0], lockers[1][1] - lockers[0][1]);
  assert.ok(apart - 4.2 > 1 && apart - 4.2 < 1.5, `${apart}`);
  assert.ok(Math.min(...hooks.map((at) => Math.hypot(at[0] - mat[0], at[1] - mat[1]))) > 1.75 + 1);
  // Harrin koppi's higher desk is on the side with the coat racks, and the lower one further from them.
  const [higher, lower] = ofKind(shapes, "deskTop");
  assert.ok(higher.properties.height > lower.properties.height + 0.15);
  const deskMiddles = middles("deskTop").map(([east]) => east);
  assert.ok(deskMiddles[1] < deskMiddles[0] && deskMiddles[0] < Math.min(...western.map(([east]) => east)));
  // The wall of the higher one goes further in near the floor, and nothing is under the lower one.
  const [[wallOfDesk], [foot]] = [ofKind(shapes, "desk"), ofKind(shapes, "deskFoot")];
  assert.equal(ofKind(shapes, "desk").length + ofKind(shapes, "deskFoot").length, 2);
  assert.equal(foot.properties.height, wallOfDesk.properties.base);
  assert.ok(reach([wallOfDesk], 0)[1] - reach([foot], 0)[1] > 0.05);
  assert.ok(reach([foot], 0)[0] > reach([lower], 0)[1] - 0.3, "none of it under the lower one");
  const [pillar] = middles("pillar");
  assert.ok(Math.abs(pillar[0] - deskMiddles[0]) < 1.5 && pillar[0] > deskMiddles[0], "at the corner of the two");
  // The glass starts where the low wall ends.
  const [sill] = ofKind(shapes, "windowSill");
  const [onDesk, inWall] = [true, false].map((is) =>
    ofKind(shapes, "pane").filter(({ properties }) => (properties.height < 1) === is),
  );
  assert.equal(inWall.length, 5 + 2);
  for (const pane of inWall) assert.equal(pane.properties.base, sill.properties.height);
  // The short panes are just above the higher desk, and not over the lower one.
  assert.equal(onDesk.length, 3 + 2);
  for (const pane of onDesk) near(pane.properties.base, higher.properties.height + 0.07);
  assert.ok(reach(onDesk, 0)[0] >= reach([higher], 0)[0] - 0.01);
  // With a stand at both ends of every pane, six faces each, from the desk up.
  const stands = facesFrom(corner).filter(({ kind }) => kind === "glassStand");
  assert.equal(stands.length, 6 * (4 + 3));
  const ups = stands.flatMap(({ corners }) => corners.map(([, , up]) => up));
  assert.ok(ups.every((up) => Number.isFinite(up)));
  near(Math.min(...ups), higher.properties.height, 0.02);
  // Every leg stands on the floor and goes up to its table.
  const legs = facesFrom(corner).filter(({ kind }) => kind === "tableLeg");
  assert.ok(Math.min(...legs.flatMap(({ corners }) => corners.map(([, , up]) => up))) > -0.05);
  assert.equal(entrance(2, [{ ...piazza, floor: 2 }]), null);
  assert.equal(entrance(1, [room("Studio", 1, piazza.geometry)]), null);
  assert.equal(entrance(1, [room("Piazza", 1, rect(500, 0, 510, 10, corner))]), null);
  // The outer wall is open there, and as it was in a map of something else.
  const wall = rect(-1, 0.4, 13, 0.6, corner).coordinates;
  assert.ok(drawnWalls(1, [piazza])(wall).length > 1);
  assert.equal(drawnWalls(1, [])(wall).length, 1);
  assert.equal(ofKind(shapes, "windowSill").length, 2, "on both sides of the entrance");
  // The wall by the staircase that the school does not have goes whole, and one beside it stays.
  const [end, start] = [[24.8189674, 60.18395713], [24.81901526, 60.18381137]].map((at) => toMetres(corner, at));
  const along = (aside) =>
    [[start, -0.15], [end, -0.15], [end, 0.15], [start, 0.15], [start, -0.15]].map(
      ([[x, y], out]) => rect(x + out + aside, y, x + out + aside, y, corner).coordinates[0][0],
    );
  assert.equal(drawnWalls(1, [piazza])([along(0)]).length, 0);
  assert.equal(drawnWalls(1, [])([along(0)]).length, 1);
  assert.equal(drawnWalls(1, [piazza])([along(2)]).length, 1);
  assert.ok(drawnWalls(1, [piazza])(rect(-13, -1.9, -7, -1, corner).coordinates).length > 1);
});

/** The library's outline in metres, turned upright: the WC and the meeting room take a corner each. */
const LIBRARY = [
  [0, 0], [4.93, 0], [4.93, -2.7], [12.07, -2.7], [12.45, 18.9], [4.7, 18.9], [4.77, 14.68], [0, 14.68], [0, 0],
];

test("puts bookshelves and two round sofas in the library, clear of its walls and each other", () => {
  const helmet = room("Helmet", 1, { type: "Polygon", coordinates: [LIBRARY.map(([x, y]) => rect(x, y, x, y).coordinates[0][0])] });
  const shapes = libraryShapes(1, [helmet]);
  for (const shape of shapes) {
    const { kind, base, height } = shape.properties;
    const covers = area(inRoom(shape).slice(0, -1));
    assert.ok(covers > LEAST_DRAWN_M2, `${kind} covers ${covers}`);
    assert.ok(height > base && height <= 1.2, kind);
    const [[west, east], [south, north]] = [reach([shape], 0), reach([shape], 1)];
    // Those are in the walls or behind them, and the solid part reaches the northern one.
    if (["pane", "windowSill", "windowPost", "libraryDoor", "libraryDoorHandle", "libraryWall", "redLocker", "redLockerEdge"].includes(kind)) continue;
    assert.ok(west > 0.05 && east < 12.3 && south > 0.05 && north < 14.7, `${kind} ${[west, east, south, north]}`);
  }
  const sofas = ofKind(shapes, "librarySofa").filter(({ properties }) => properties.height - properties.base === 0.2);
  assert.equal(sofas.length, 6);
  // A narrow hall is left between the WC and the solid part behind the last shelves.
  const [solid] = ofKind(shapes, "libraryWall");
  assert.ok(reach([solid], 0)[0] - 4.77 > 1.5 && reach([solid], 0)[0] - 4.77 < 2.5);
  // From the meeting room on: wall, the door, wall again, and glass that ends before the corner.
  const inHallwayWall = shapes.filter((shape) => reach([shape], 1)[1] < 0);
  const [door, glass] = ["libraryDoor", "pane"].map((kind) => reach(ofKind(inHallwayWall, kind), 0));
  assert.ok(door[0] > 5.2 && glass[0] - door[1] > 0.3 && glass[1] < 11.95);
  const pieces = drawnWalls(1, [helmet])(rect(4.9, -2.85, 12, -2.55).coordinates);
  const left = pieces.map((rings) => reach([{ geometry: { coordinates: rings.rings } }], 0)).sort(([a], [b]) => a - b);
  assert.equal(left.length, 3);
  near(left[0][1], door[0], 0.02);
  near(left[1][0], door[1], 0.02);
  near(left[2][0], glass[1], 0.02);
  // The lockers are in the hallway, from the end of the glass that is not by the door.
  const [lockers] = ofKind(shapes, "redLocker");
  const pane = (glass[1] - glass[0]) / 4;
  const [from, to] = reach([lockers], 0);
  near(to, glass[1], 0.03);
  assert.ok(to - from > 1.5 * pane && to - from < 2 * pane);
  assert.ok(reach([lockers], 1)[1] < Math.min(...ofKind(inHallwayWall, "pane").map((shape) => reach([shape], 1)[0])));
  assert.equal(ofKind(shapes, "redLockerEdge").length, 4);
  // The window is between two shelves, with the table in front of it.
  const [sill, table] = ["windowSill", "libraryTable"].map((kind) => reach(ofKind(shapes, kind), 1));
  const byWindow = ofKind(shapes, "shelfFrame").filter((shape) => reach([shape], 0)[0] > 11.6);
  assert.ok(byWindow.every((shape) => reach([shape], 1)[1] < sill[0] || reach([shape], 1)[0] > sill[1]));
  near((sill[0] + sill[1]) / 2, (table[0] + table[1]) / 2, 0.1);
  assert.equal(drawnWalls(1, [helmet])(rect(12, 5, 12.3, 18.9).coordinates).length, 2);
  // No piece of a sofa stands in a shelf.
  const boxes = ofKind(shapes, "shelfFrame").map((shape) => [reach([shape], 0), reach([shape], 1)]);
  for (const [x, y] of ofKind(shapes, "librarySofa").flatMap(inRoom)) {
    assert.ok(!boxes.some(([[w, e], [s, n]]) => x > w && x < e && y > s && y < n), `${x} ${y}`);
  }
  // Three of the pieces are on the platform, and lie on it.
  const [platform] = ofKind(shapes, "libraryPlatform");
  const raised = sofas.filter(({ properties }) => properties.base > 0);
  // A shelf closes it off to the north, from the western wall.
  const [, end] = reach([platform], 1);
  const across = ofKind(shapes, "shelfFrame").filter(
    (shape) => reach([shape], 1)[0] >= end - 0.01 && reach([shape], 1)[1] < end + 0.5 && reach([shape], 0)[1] < 4.2,
  );
  assert.ok(reach(across, 0)[0] < 0.2 && reach(across, 0)[1] > 2.5);
  assert.equal(raised.length, 3);
  for (const axis of [0, 1]) {
    assert.ok(reach(raised, axis)[0] > reach([platform], axis)[0] && reach(raised, axis)[1] < reach([platform], axis)[1]);
  }
  assert.ok(raised.every(({ properties }) => Math.abs(properties.base - platform.properties.height) < 1e-9));
  assert.deepEqual(libraryShapes(2, [{ ...helmet, floor: 2 }]), []);
  assert.deepEqual(libraryShapes(1, [room("Helmet", 1, rect(0, 0, 8, 6))]), [], "redrawn as something else");
});

test("furnishes Temenurkka along Otasali's wall, and keeps the way through it clear", () => {
  const corner = room("Temenurkka", 1, rect(3, -6.6, 18.3, 0));
  const shapes = cornerShapes(1, [corner]);
  for (const shape of shapes) {
    const [west, east] = reach([shape], 0);
    const [south, north] = reach([shape], 1);
    assert.ok(west > 3.1 && east < 18.2 && south > -6.46 && north < 0.09, shape.properties.kind);
    const covers = area(inRoom(shape).slice(0, -1));
    assert.ok(covers > LEAST_DRAWN_M2, `${shape.properties.kind} covers ${covers}`);
    assert.ok(shape.properties.height > shape.properties.base && shape.properties.height <= 1.2);
  }
  // From the west, as in the photo from the hallway: piano, guitars, sofa.
  const from = (kind) => reach(ofKind(shapes, kind), 0);
  assert.ok(from("piano")[1] < from("guitar")[0] && from("guitar")[1] < from("greySofa")[0]);
  // The glass box is by the windows, with a mat outside its door and another that fills it.
  const box = [0, 1].map((axis) => reach(ofKind(shapes, "pane"), axis));
  const [outer, inner] = ofKind(shapes, "doormat");
  const mat = reach([outer], 1);
  assert.ok(mat[0] > box[1][1] - 0.05 && mat[1] < reach(ofKind(shapes, "greySofa"), 1)[0]);
  for (const axis of [0, 1]) {
    const [low, high] = reach([inner], axis);
    assert.ok(low >= box[axis][0] - 0.001 && high < box[axis][1] && high - low > box[axis][1] - box[axis][0] - 0.2);
  }
  // The sofa in front of the screen: a straight piece against the outer wall and two curved ones, with gaps.
  const [straight, ...curved] = ofKind(shapes, "lightSofa")
    .filter(({ properties }) => properties.base === 0)
    .sort((a, b) => a.geometry.coordinates[0].length - b.geometry.coordinates[0].length);
  near(reach([straight], 1)[0], -6.6 + 0.15);
  assert.equal(straight.geometry.coordinates[0].length, 5);
  assert.equal(curved.length, 2);
  assert.ok(curved.every(({ geometry }) => geometry.coordinates[0].length > 12));
  const [byStraight, byPiano] = curved.sort((a, b) => reach([a], 1)[0] - reach([b], 1)[0]);
  for (const [one, other] of [[straight, byStraight], [byStraight, byPiano]]) {
    const gap = Math.min(
      ...inRoom(one).flatMap(([x, y]) => inRoom(other).map(([a, b]) => Math.hypot(x - a, y - b))),
    );
    assert.ok(gap > 0.4 && gap < 1.2, `${gap}`);
  }
  // There is room to sit at the piano.
  assert.ok(reach(ofKind(shapes, "piano"), 1)[0] - reach([byPiano], 1)[1] > 0.6);
  assert.ok(from("screen")[1] < from("lightSofa")[0] + 0.1);
  // Which corner the ring starts at, and which way round, makes no difference.
  const ring = corner.geometry.coordinates[0].slice(0, 4).reverse();
  const turned = room("Temenurkka", 1, { type: "Polygon", coordinates: [[...ring, ring[0]]] });
  near(reach(cornerShapes(1, [turned]), 0)[0], reach(shapes, 0)[0]);
  near(reach(cornerShapes(1, [turned]), 1)[1], reach(shapes, 1)[1]);
  assert.deepEqual(cornerShapes(2, [{ ...corner, floor: 2 }]), []);
  assert.deepEqual(cornerShapes(null, [corner]), []);
  assert.deepEqual(cornerShapes(1, [room("Temenurkka", 1, rect(0, 0, 4, 3))]), [], "redrawn as something else");
});

const numbered = (number, geometry) => ({ ...room("Opetustila", 1, geometry), room_number: number });
const CURTAINED = numbered("1519", rect(30, 10, 45, 18));
const GLAZED = numbered("1520", rect(45, 10, 60, 18));

test("opens the front of the room with curtains and the one with glass, and no other wall", () => {
  const walls = drawnWalls(1, [CURTAINED, GLAZED]);
  const left = (wall) =>
    walls(wall.coordinates).map(({ rings }) => reach([{ geometry: { coordinates: rings } }], 0));
  // Only the ends are left of the wall towards the hallway, where the walls between the rooms meet it.
  const front = left(rect(29.9, 9.9, 45.1, 10.1)).sort((a, b) => a[0] - b[0]);
  assert.equal(front.length, 2);
  near(front[0][1], 30.2);
  near(front[1][0], 44.8);
  for (const wall of [rect(29.9, 9.9, 30.1, 18.1), rect(29.9, 17.9, 45.1, 18.1), rect(29.9, 6.9, 45.1, 7.1)]) {
    assert.deepEqual(walls(wall.coordinates), [{ rings: wall.coordinates, black: false }]);
  }
  const { coordinates } = rect(29.9, 9.9, 45.1, 10.1);
  assert.deepEqual(drawnWalls(2, [CURTAINED])(coordinates), [{ rings: coordinates, black: false }]);
});

test("hangs curtains with a gap in the middle, and stands panes of glass side by side without bars", () => {
  assert.deepEqual(frontShapes(2, [CURTAINED, GLAZED]), []);
  assert.deepEqual(frontShapes(1, [numbered("1518", rect(0, 0, 15, 8))]), []);
  const gapsOf = (shapes) => {
    const spans = shapes.map((shape) => reach([shape], 0)).sort((a, b) => a[0] - b[0]);
    return spans.slice(1).map(([from], i) => [spans[i][1], from]).filter(([a, b]) => b - a > 0.01);
  };
  const curtains = ofKind(frontShapes(1, [CURTAINED]), "curtain", "curtainFold");
  const [gap, ...others] = gapsOf(curtains);
  assert.deepEqual(others, []);
  near(gap[1] - gap[0], 1.6);
  near((gap[0] + gap[1]) / 2, 37.5);

  const glass = frontShapes(1, [GLAZED]);
  assert.ok(glass.length > 5 && glass.every(({ properties }) => properties.kind === "pane"));
  assert.ok(gapsOf(glass).every(([a, b]) => b - a < 0.05));
});

test("glazes the two classrooms on floor 4 towards the hallway south of them, and only there", () => {
  const rooms = ["4219", "4223"].map((number, i) => ({
    ...room("Opetustila", 4, rect(i * 20, 0, i * 20 + 15, 5)),
    room_number: number,
  }));
  assert.ok(rooms.every((each) => frontShapes(4, [each]).every(({ properties }) => properties.kind === "pane")));
  const across = reach(frontShapes(4, rooms), 1);
  assert.ok(across[0] > -0.1 && across[1] < 0.1);
  const walls = drawnWalls(4, rooms);
  for (const x of [0, 20]) {
    assert.equal(walls(rect(x - 0.1, -0.1, x + 15.1, 0.1).coordinates).length, 2);
    assert.equal(walls(rect(x - 0.1, 4.9, x + 15.1, 5.1).coordinates).length, 1);
  }
});

test("puts green curtains and glass on the side where the hallway of floor 3 is", () => {
  const at = (title, room_number) => ({ ...room(title, 3, rect(0, 0, 7, 12)), room_number });
  const near0 = ([from, to], line) => Math.abs(from - line) < 0.2 && Math.abs(to - line) < 0.2;
  const east = frontShapes(3, [at("Opetustila", "3145")]);
  assert.ok(ofKind(east, "greenCurtain", "greenCurtainFold").length > 20);
  assert.ok(near0(reach(east, 0), 7));
  assert.ok(near0(reach(frontShapes(3, [at("Opetustila", "3225")]), 1), 12));
  // A window in the wall, from two metres after the corner by 3225 to one metre before the other.
  const windowed = [at("Opetustila", "3226")];
  const [from, to] = reach(frontShapes(3, windowed), 0);
  near(from, 2);
  near(to, 6);
  assert.equal(drawnWalls(3, windowed)(rect(-0.1, 11.9, 7.1, 12.1).coordinates).length, 2);
  // No wall in the map data here, so its solid ends are drawn too, up to both corners.
  const open = frontShapes(3, [{ ...room("Opetustila", 3, rect(0, 0, 12, 6.8)), room_number: "3142" }]);
  const solid = ofKind(open, "frontWall").map((each) => reach([each], 1)).sort((a, b) => a[0] - b[0]);
  assert.equal(solid.length, 2);
  [0, 2, 5.8, 6.8].forEach((end, i) => near(solid.flat()[i], end));
  // The teachers' rooms have no number, and glass on both sides that the hallway passes.
  const teachers = [at("Opettajat", null)];
  const walls = drawnWalls(3, teachers);
  const pieces = [rect(-0.1, -0.1, 7.1, 0.1), rect(-0.1, -0.1, 0.1, 12.1), rect(6.9, -0.1, 7.1, 12.1), rect(-0.1, 11.9, 7.1, 12.1)];
  assert.deepEqual(pieces.map(({ coordinates }) => walls(coordinates).length), [2, 2, 1, 1]);
});

test("makes nothing in these rooms so small that the map would leave it out", () => {
  const shapes = [...theatreShapes(1, [OTASALI]), ...frontShapes(1, [CURTAINED, GLAZED])];
  for (const shape of shapes) {
    const [ring] = shape.geometry.coordinates;
    const covers = area(inRoom({ geometry: { coordinates: [ring.slice(0, -1)] } }));
    assert.ok(covers > LEAST_DRAWN_M2, `${shape.properties.kind} covers ${covers}`);
  }
});

test("carpets the three rooms beside the hallway in a darker orange", () => {
  const palette = { theatre: "black", orangeCarpet: "pale", orangeCarpetRoom: "red", classroom: "grey", floors: {}, night: { colour: "#000000", share: 0 } };
  const colour = (number) => colourOfRoom(palette, 1, numbered(number, rect(0, 0, 5, 5)));
  assert.deepEqual(["1518", " 1519", "1520"].map(colour), ["red", "red", "red"]);
  assert.equal(colour("1504"), "black");
  assert.equal(colour("1317"), "grey");
});

test("keeps a black room dark and the sports hall blue when they are marked", () => {
  const palette = { theatre: "#404040", accent: "#0000ff", lesson: "#ffffff", sportsFloor: "#a0d0f0" };
  const colour = (title, number) => markedColourOfRoom(palette, { title, room_number: number });
  assert.equal(colour("Opetustila", "1518"), "#ffffff");
  assert.equal(colour("Liikuntasali", "LI1"), "#a0d0f0");
  for (const dark of [colour("Otasali", "1508"), colour("Musiikki", "1504"), colour("Temevarasto", null)]) {
    const [red, green, blue] = [1, 3, 5].map((at) => parseInt(dark.slice(at, at + 2), 16));
    assert.ok(red <= 0x40 && green <= 0x40 && blue > 0x40 && blue < 0x80, dark);
  }
});

test("makes a store with a name out of the solid block behind the stage", () => {
  const rooms = withTheatreStore([{ ...OTASALI, id: "a", room_number: "1508", wilma_id: "1" }]);
  assert.equal(rooms.length, 2);
  const [, store] = rooms;
  assert.equal(store.title, "Temevarasto");
  assert.equal(store.floor, 1);
  assert.deepEqual([store.room_number, store.wilma_id], [null, null]);
  assert.notEqual(store.id, "a");
  near(reach([store], 1)[0], STAGE + 2.62);
  // Not twice, not over one from the editor, and not without Otasali.
  assert.equal(withTheatreStore(rooms), rooms);
  const own = [{ ...OTASALI, id: "a" }, { id: "b", title: "Temevarasto ", floor: 1, geometry: null }];
  assert.equal(withTheatreStore(own), own);
  assert.deepEqual(withTheatreStore([{ ...OTASALI, id: "a", title: "Fysiikka" }]).length, 1);

  // Only the walls round it are left of the block.
  const block = partsOf(rect(14.65, STAGE + 2.77, 21.84, STAGE + 7.44));
  for (const { across, along } of block) {
    assert.ok(Math.min(across[1] - across[0], along[1] - along[0]) < 0.25, `solid at ${across}, ${along}`);
  }
});

/** Where the block really is: in the middle of the orange carpet. The walls round it have a hole of their own. */
const LIIKUNTASALI = { ...room("Liikuntasali", 0, rect(6.5, -3, 39, 17)), room_number: "LI1" };
const INSIDE = rect(5.5, -3, 38, 17).coordinates[0];
const wallOf = (id, geometry) => ({ id, type: "wall", floor: 1, geometry });
const FRAME = wallOf("frame", {
  type: "Polygon",
  coordinates: [rect(5.2, -3.3, 38.3, 17.3).coordinates[0], [...INSIDE].reverse()],
});
const BLOCK = wallOf("block", rect(5.4, -7, 38.1, 17.1));

test("finds the sports hall by its name and by the walls round it on the floor above", () => {
  const hall = sportsHall([LIIKUNTASALI], [BLOCK, FRAME]);
  assert.equal(hall.floor, 1);
  assert.deepEqual(hall.hole, [...INSIDE].reverse());
  assert.equal(sportsHall([LIIKUNTASALI], [BLOCK]), null, "no walls round it");
  assert.equal(sportsHall([LIIKUNTASALI], [{ ...FRAME, floor: 2 }]), null, "on another floor");
  assert.equal(sportsHall([room("Kuntosali", 0, LIIKUNTASALI.geometry)], [FRAME]), null);
  assert.equal(sportsHall([room("Liikuntasali", 0, rect(60, 0, 92, 18))], [FRAME]), null, "somewhere else");
  assert.equal(sportsHall([room("Liikuntasali", 0, null)], [FRAME]), null);
});

test("opens the block over the sports hall, and leaves what stands beside it", () => {
  const { opening } = sportsHall([LIIKUNTASALI], [FRAME]);
  const walls = drawnWalls(1, [LIIKUNTASALI], opening);
  const left = walls(BLOCK.geometry.coordinates).map(({ rings }) => {
    const shape = [{ geometry: { coordinates: rings } }];
    return [reach(shape, 0), reach(shape, 1)];
  });
  for (const [across, along] of left) {
    const isBeside = across[1] < 5.51 || across[0] > 37.99 || along[1] < -2.99 || along[0] > 16.99;
    assert.ok(isBeside, `${across}, ${along} is in the hall`);
  }
  assert.ok(left.some(([, along]) => along[0] < -6.9 && along[1] > -3.01), "the part south of it stays");
  const { coordinates } = FRAME.geometry;
  assert.deepEqual(walls(coordinates), [{ rings: coordinates, black: false }]);
});

test("cuts off what of a room beside the sports hall lies over it", () => {
  const { opening } = sportsHall([LIIKUNTASALI], [FRAME]);
  // As the men's WC does, 5 cm too far north; its neighbour stops at the edge.
  const [floor, ...more] = without([rect(10, -8, 17, -2.95).coordinates], opening);
  assert.equal(more.length, 0);
  near(reach([{ geometry: { coordinates: floor } }], 1)[1], -3);
  const beside = rect(3, -8, 17, -3).coordinates;
  assert.deepEqual(without([beside], opening), [beside]);
  // So does the wall round that room, which has a hole of its own.
  const wall = [rect(9.8, -8.2, 17.2, -2.95).coordinates[0], rect(10, -8, 17, -3.2).coordinates[0]];
  const [left, ...others] = drawnWalls(1, [LIIKUNTASALI], opening)(wall);
  assert.deepEqual([others.length, left.rings.length], [0, 2]);
  near(reach([{ geometry: { coordinates: left.rings } }], 1)[1], -3);
});

test("lays the courts at the bottom of the sports hall, far down in the dark", () => {
  const anchor = [24.8174, 60.184];
  const faces = sportsHall([LIIKUNTASALI], [FRAME]).facesFrom(anchor);
  const ups = (kind) => faces.filter((face) => face.kind === kind).flatMap(({ corners }) => corners.map(([, , up]) => up));
  const [bottom] = ups("floor");
  assert.ok(bottom < -2 * STOREY_M, "it must not look like a floor of floor 1");
  near(Math.min(...ups("wall")), bottom);
  near(Math.max(...ups("wall")), 0);
  // Each kind of court over the one before it, and all of them on the floor.
  const heightsOf = ["badminton", "volleyball", "smallBasketball", "bigBasketball"].map((kind) => new Set(ups(kind)));
  assert.ok(heightsOf.every(({ size }) => size === 1));
  const over = heightsOf.map(([up]) => up - bottom);
  assert.ok(over.every((up, i) => up > (over[i - 1] ?? 0) && up < 0.2), `${over}`);
  // Darker than Piazza from floor 2, which loses 0.42.
  assert.ok(faces.filter(({ kind }) => kind !== "wall").every(({ dark }) => dark.every((amount) => amount > 0.5)));
  // Every wall looks at the middle, which is what the light on it goes by.
  const walls = faces.filter(({ kind }) => kind === "wall");
  assert.equal(new Set(walls.map(({ facing }) => facing.join())).size, 4);
  // As light as the walls over it at the top, as dark as the floor at the foot, and no jump on the way.
  const byHeight = walls
    .flatMap(({ corners, dark }) => corners.map(([, , up], i) => [up, dark[i]]))
    .sort(([a], [b]) => b - a);
  assert.equal(byHeight[0][1], 0);
  near(byHeight.at(-1)[1], faces.find(({ kind }) => kind === "floor").dark[0]);
  for (const [i, [up, dark]] of byHeight.slice(1).entries()) {
    assert.ok(dark >= byHeight[i][1] - 1e-9 && dark - byHeight[i][1] < 0.12, `${dark} at ${up}`);
  }
  for (const { corners, facing } of walls) {
    const [x, y] = [0, 1].map((axis) => (corners[0][axis] + corners[1][axis]) / 2);
    assert.ok((21.75 - x) * facing[0] + (7 - y) * facing[1] > 5);
  }
});

test("cuts the sports hall out of floor 1 and its carpet, on the map and in the model", () => {
  const { hole } = sportsHall([LIIKUNTASALI], [FRAME]);
  const [ground, carpet] = groundPieces(palette, 1, [hole]);
  assert.equal(ground.rings.length, 2);
  assert.equal(carpet.rings.length, 2);
  // Piazza is not on the carpet, so its hole is not cut there.
  assert.equal(groundPieces(palette, 1, [rect(80, 0, 90, 8).coordinates[0]])[1].rings.length, 1);

  const model = floorModel(1, [LIIKUNTASALI], [FRAME, BLOCK], undefined, palette);
  const [west, south] = toMetres(model.anchor, [24.8174 + 6 / PER_LNG, 60.184 - 2.5 / 111_320]);
  const size = [31.5, 19];
  const inHall = model.faces.filter(({ corners }) => {
    const [x, y] = [0, 1].map((axis) => corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length);
    return x > west && x < west + size[0] && y > south && y < south + size[1];
  });
  assert.ok(inHall.length > 50);
  for (const { corners } of inHall) assert.ok(corners.every(([, , up]) => up < -1), "nothing over the court");
  // Floor 2 sees only Piazza's part of floor 1.
  const part = floorModel(1, [LIIKUNTASALI], [FRAME, BLOCK], undefined, palette, rect(50, 0, 60, 10).coordinates[0].slice(0, -1));
  assert.ok(heights(part)[0] >= 0);
});

test("paints four courts for badminton, three small ones for basketball and a big one", () => {
  // Wide enough for a small court across it, as the real one is.
  const hall = room("Liikuntasali", 0, rect(0, 0, 35.6, 20.9));
  const drawn = courtShapes(0, [hall]);
  const courts = drawn.map((line) => ({ ...line, geometry: { coordinates: [line.geometry.coordinates] } }));
  const lines = (kind) => ofKind(courts, kind);
  const sizeOf = (shapes) => [0, 1].map((axis) => reach(shapes, axis)).map(([from, to]) => to - from);
  /** Lines right across the hall's length that are as long as `metres`, by where they are. */
  const across = (kind, metres) =>
    lines(kind)
      .filter((line) => Math.abs(sizeOf([line])[1] - metres) < 0.25)
      .map((line) => reach([line], 0)[0])
      .sort((a, b) => a - b);

  const big = sizeOf(lines("bigBasketball"));
  near(big[0], 28.2, 0.05);
  near(big[1], 15.2, 0.05);
  // Once round each court, and two more lines for each of badminton: singles and pairs.
  assert.equal(across("smallBasketball", 18.4).length, 3);
  assert.equal(across("badminton", 13.4).length, 12);
  const [length, width] = sizeOf(lines("volleyball"));
  near(length, 18, 0.05);
  near(width, 9.14, 0.05);
  // Everything stays on the floor.
  const [west, east] = reach(courts, 0);
  const [south, north] = reach(courts, 1);
  assert.ok(west > 0.3 && east < 35.3 && south > 0.3 && north < 20.6);

  assert.deepEqual(courtShapes(1, [hall]), [], "only on the floor it is on");
  assert.deepEqual(courtShapes(0, [room("Kuntosali", 0, hall.geometry)]), []);
  assert.deepEqual(courtShapes(0, [room("Liikuntasali", 0, rect(0, 0, 12, 8))]), [], "too small for any of them");
});

test("lets the lines of the courts fade out at their sides", () => {
  const at = ([x, y]) => [24.8174 + x / PER_LNG, 60.184 + y / 111_320];
  const line = (path) => ({
    geometry: { type: "LineString", coordinates: path.map(at) },
    properties: { kind: "volleyball", width: 0.14 },
  });
  const [low, middle, high, ...more] = courtFaces([line([[0, 0], [5, 0]])], at([0, 0]), 0);
  assert.equal(more.length, 0);
  assert.deepEqual([low, middle, high].map(({ opacity }) => opacity), [[0, 0, 1, 1], [1, 1, 1, 1], [1, 1, 0, 0]]);
  // As wide as it is painted between the middles of its two soft edges.
  const edges = [low, middle, high].map(({ corners }) => [corners[0][1], corners[2][1]]);
  near(edges[0][0], -(0.14 + LINE_BLUR_M) / 2, 1e-4);
  near(edges[2][1], (0.14 + LINE_BLUR_M) / 2, 1e-4);
  near(edges[1][1] - edges[1][0], 0.14 - LINE_BLUR_M, 1e-4);
  // Round a court it closes: every corner of a piece is one of the next.
  const round = courtFaces([line([[0, 0], [5, 0], [5, 3], [0, 3], [0, 0]])], at([0, 0]), 0);
  assert.equal(round.length, 12);
  for (let i = 0; i < 12; i++) {
    const next = round[(i + 3) % 12].corners;
    near(round[i].corners[1][0], next[0][0], 1e-4);
    near(round[i].corners[1][1], next[0][1], 1e-4);
  }
});

const YRITYSKYLA = room("Yrityskylä", 1, rect(0, 0, 6.2, 3.8));
const stairsAt = (id, geometry) => ({ id, type: "stairs", floor: 1, geometry });

test("winds a staircase up from Yrityskylä to the floor above", () => {
  const elsewhere = stairsAt("other", rect(20, 0, 23, 3));
  const own = stairsAt("spiral", rect(0.1, 0.4, 2.7, 3.6));
  const stairs = spiralStairs(1, [YRITYSKYLA], [elsewhere, own]);
  assert.equal(stairs.featureId, "spiral");
  assert.equal(stairs.roomId, "Yrityskylä");
  // Out to three walls of the room, and to its middle towards the fourth.
  const stepsOf = ofKind(stairs.shapes, "spiralStep");
  const [west, east] = reach(stepsOf, 0);
  const [south, north] = reach(stepsOf, 1);
  near(west, 0);
  near(south, 0);
  near(north, 3.8);
  near(east, 1.9);
  // It fills that end, corners included, but for its half of the hole in the middle.
  const well = 0.42;
  near(covered(stepsOf.map((step) => inRoom(step).slice(0, -1))), 1.9 * 3.8 - (Math.PI * well ** 2) / 2, 0.02);
  for (const step of stepsOf) {
    for (const [x, y] of inRoom(step)) assert.ok(Math.hypot(x - 1.9, y - 1.9) > well - 0.01);
  }
  // It starts and ends square to the long walls, half round from each other.
  const [first, last] = [stepsOf[0], stepsOf.at(-1)].map((step) => inRoom(step));
  near(first[0][0], first[1][0]);
  near(first[1][1], 3.8);
  near(last[2][0], last[3][0]);
  near(last[2][1], 0);
  // Which way round the corners are listed makes no difference.
  const turned = { ...YRITYSKYLA, geometry: { type: "Polygon", coordinates: [[...YRITYSKYLA.geometry.coordinates[0]].reverse()] } };
  for (const [i, shape] of spiralStairs(1, [turned], [own]).shapes.entries()) {
    inRoom(shape).forEach(([x, y], corner) => {
      near(x, inRoom(stairs.shapes[i])[corner][0]);
      near(y, inRoom(stairs.shapes[i])[corner][1]);
    });
  }
  // Every step is as much higher than the last, up to the floor above.
  const steps = ofKind(stairs.shapes, "spiralStep").map(({ properties }) => properties);
  steps.forEach(({ base, height }, i) => {
    near(base, i ? steps[i - 1].height : 0, 1e-9);
    assert.ok(height > base);
  });
  near(steps.at(-1).height, STOREY_M);
  // The name goes beside it, in the free part of the room.
  const [x, y] = inRoom({ geometry: { coordinates: [[stairs.beside]] } })[0];
  assert.ok(x > east + 1 && x < 5.2 && y > 0.8 && y < 3, `${x}, ${y}`);
  for (const shape of stairs.shapes) {
    const covers = area(inRoom(shape).slice(0, -1));
    assert.ok(covers > LEAST_DRAWN_M2, `${shape.properties.kind} covers ${covers}`);
  }

  assert.equal(spiralStairs(1, [YRITYSKYLA], [elsewhere]), null, "no staircase in the room");
  assert.equal(spiralStairs(2, [YRITYSKYLA], [own]), null);
  assert.equal(spiralStairs(1, [room("Varasto", 1, YRITYSKYLA.geometry)], [own]), null);
  assert.equal(spiralStairs(null, [YRITYSKYLA], [own]), null);
});

/** As they are: Studio in the north, the hallway in the south, and OPK-huone past the top in the east. */
const STUDIO = room("Studio", 1, rect(-1, 5, 9, 14));
const OPK = room("OPK-huone", 1, rect(20, 0, 25, 5));
const DOWN = stairsAt("down", rect(0, 0, 7.12, 4.7));

test("starts Yrityskylä's floor at the top of its staircase", () => {
  const own = stairsAt("spiral", rect(0.1, 0.4, 2.7, 3.6));
  const { floorShape, shapes, facesFrom, up } = spiralStairs(1, [YRITYSKYLA], [own]);
  assert.equal(up, STOREY_M);
  near(floorShape.properties.height, ofKind(shapes, "spiralStep").at(-1).properties.height, 1e-9);
  // From the last step to the far wall, less its half of the hole.
  const [wide, deep] = [0, 1].map((axis) => reach([floorShape], axis));
  near(wide[0], 1.9);
  near(wide[1], 6.2);
  near(deep[0], 0);
  near(deep[1], 3.8);
  near(area(inRoom(floorShape).slice(0, -1)), 4.3 * 3.8 - (Math.PI * 0.42 ** 2) / 2, 0.02);
  // The walls round it stand on those below.
  const walls = ofKind(shapes, "upperWall");
  assert.equal(walls.length, 3);
  for (const { properties } of walls) assert.deepEqual([properties.base, properties.height], [1.2, STOREY_M + 1.2]);

  const anchor = YRITYSKYLA.geometry.coordinates[0][0];
  const faces = facesFrom(anchor);
  const [x0, y0] = toMetres(anchor, [24.8174, 60.184]);
  const points = faces
    .filter(({ kind }) => kind === "metalRail")
    .flatMap(({ corners }) => corners.map(([x, y, z]) => [x - x0, y - y0, z]));
  near(Math.max(...points.map(([, , z]) => z)), STOREY_M + 0.625);
  // Along the edge over the low steps, and not where you step off the last one.
  const atEdge = points.filter(([x, , z]) => Math.abs(x - 1.95) < 0.05 && z > STOREY_M + 0.5);
  assert.ok(Math.max(...atEdge.map(([, y]) => y)) > 3.7);
  assert.ok(Math.min(...atEdge.map(([, y]) => y)) > 1.3);
  // Down the hole it gets darker.
  const sides = faces.filter(({ kind, facing }) => kind === "spiralWell" && facing[2] === 0);
  assert.ok(sides.length > 40);
  for (const { corners, dark } of sides) {
    assert.ok(corners[0][2] < corners[2][2] && dark[0] > dark[2]);
  }
});

test("slopes a bar along its path, and cuts it at the ground", () => {
  const path = [[0, 0, 1], [4, 0, -1]];
  const bar = barFaces(path, 0.1, 0.2);
  assert.equal(bar.length, 6);
  for (const { corners, facing } of bar) {
    assert.equal(corners.length, 4);
    near(Math.hypot(...facing), 1);
  }
  const [above, below] = [1, -1].map((side) => bar.flatMap((face) => halfOf(face, side)));
  assert.ok(above.every(({ corners }) => corners.every(([, , up]) => up >= 0)));
  assert.ok(below.every(({ corners }) => corners.every(([, , up]) => up <= 0)));
  // The two halves meet where the bar goes through the floor.
  near(Math.max(...above.flatMap(({ corners }) => corners.map(([x]) => x))), 2.2);
  near(Math.min(...below.flatMap(({ corners }) => corners.map(([x]) => x))), 1.8);
  // A corner is as wide as the rest, and a post stands where it is told to.
  const turned = barFaces([[0, 0, 0], [2, 0, 0], [2, 2, 0]], 0.2, 0.2);
  near(Math.max(...turned.flatMap(({ corners }) => corners.map(([x]) => x))), 2.1);
  const post = postFaces([1, 1], 0, 2, 0.1);
  assert.deepEqual(post.map(({ corners }) => corners.length), [4, 4, 4, 4]);
  near(Math.max(...post.flatMap(({ corners }) => corners.map(([x]) => x))), 1.05);
});

test("paints Studio's walls black inside and hangs a green screen by the staircase", () => {
  // A wall 20 cm thick between Studio and the staircase, with the room's outline down its middle.
  const wall = rect(-1, 4.9, 9, 5.1).coordinates;
  const parts = studioWalls(1, [STUDIO])({ rings: wall, black: false });
  const side = (black) =>
    reach(parts.filter((part) => part.black === black).map(({ rings }) => ({ geometry: { coordinates: rings } })), 1);
  near(side(true)[0], 5);
  near(side(true)[1], 5.1);
  near(side(false)[0], 4.9);
  near(side(false)[1], 5);
  assert.deepEqual(studioWalls(2, [STUDIO])({ rings: wall, black: false }), [{ rings: wall, black: false }]);

  const { hole } = stairsDown(1, [STUDIO, OPK], [DOWN]);
  const [screen, bar] = ["greenScreen", "screenBar"].map(
    (kind) => ofKind(studioShapes(1, [STUDIO], hole), kind)[0],
  );
  const [low, high] = reach([screen], 1);
  assert.ok(low > 5.1 && high < 6, `${low} to ${high}`);
  near((reach([screen], 0)[0] + reach([screen], 0)[1]) / 2, 4);
  assert.equal(bar.properties.base, screen.properties.height);
  assert.ok(area(inRoom(screen).slice(0, -1)) > LEAST_DRAWN_M2);
  assert.deepEqual(studioShapes(1, [STUDIO], undefined), []);
  assert.deepEqual(studioShapes(0, [STUDIO], hole), []);
});

test("leads down from the end towards OPK-huone, a step at a time", () => {
  const anchor = [24.8174, 60.184];
  const stairs = stairsDown(1, [STUDIO, OPK], [stairsAt("other", rect(30, 0, 34, 4)), DOWN]);
  assert.equal(stairs.featureId, "down");
  const faces = stairs.facesFrom(anchor);
  const kind = (name) => faces.filter((face) => face.kind === name);
  // Eleven steps between the two floors, each lower and further west than the last.
  const treads = kind("stairTread").map(({ corners }) => ({
    up: corners[0][2],
    west: Math.min(...corners.map(([x]) => x)),
  }));
  assert.equal(treads.length, 11);
  treads.forEach(({ up, west }, i) => {
    near(up, -((i + 1) * STOREY_M) / 12, 1e-6);
    if (i) assert.ok(west < treads[i - 1].west);
  });
  assert.equal(kind("stairRiser").length, 12);
  for (const { facing } of kind("stairRiser")) near(facing[0], -1);
  near(kind("stairBottom")[0].corners[0][2], -STOREY_M);
  // Darker the further down, from nothing at floor 1.
  const byHeight = faces
    .flatMap(({ corners, dark }) => corners.map(([, , up], i) => [up, dark[i]]))
    .sort(([a], [b]) => b - a);
  for (const [i, [, dark]] of byHeight.slice(1).entries()) assert.ok(dark >= byHeight[i][1] - 1e-9);
  near(byHeight.at(-1)[1], 0.42);
  // Every wall looks at the middle, and the one over the foot lets you out under it.
  const walls = kind("wall");
  for (const { corners, facing } of walls) {
    const [x, y] = [0, 1].map((axis) => (corners[0][axis] + corners[1][axis]) / 2);
    assert.ok((3.5 - x) * facing[0] + (2.4 - y) * facing[1] > 0);
  }
  const overFoot = walls.filter(({ corners }) => corners.every(([x]) => Math.abs(x) < 0.05));
  near(Math.min(...overFoot.flatMap(({ corners }) => corners.map(([, , up]) => up))), -0.5);

  assert.equal(stairsDown(0, [STUDIO, OPK], [DOWN]), null, "on floor 0 it is flat");
  assert.equal(stairsDown(2, [STUDIO, OPK], [DOWN]), null);
  assert.equal(stairsDown(null, [STUDIO, OPK], [DOWN]), null);
  assert.equal(stairsDown(1, [STUDIO], [DOWN]), null, "nothing says which end is the top");
  assert.equal(stairsDown(1, [STUDIO, OPK], [stairsAt("other", rect(30, 0, 34, 4))]), null);
  assert.equal(stairsDown(1, [{ ...STUDIO, floor: 2 }, OPK], [DOWN]), null);
});

test("stands a low wall, handrails and red lockers round the staircase down", () => {
  const { shapes, hole, facesFrom, railsFrom } = stairsDown(1, [STUDIO, OPK], [DOWN]);
  const reaches = (kind) => [reach(ofKind(shapes, kind), 0), reach(ofKind(shapes, kind), 1)];
  const [, [south, north]] = reaches("parapet");
  near(south, 0);
  // The hole starts behind the low wall, and ends at the other three sides.
  const [holeWide, holeDeep] = [0, 1].map((axis) => reach([{ geometry: { coordinates: [hole] } }], axis));
  near(holeDeep[0], north);
  near(holeDeep[1], 4.7);
  near(holeWide[0], 0);
  near(holeWide[1], 7.12);
  // The lockers are on the far side of the hallway, which stays clear, in three rows.
  const lockers = ofKind(shapes, "redLocker");
  const [, deep] = reaches("redLocker");
  assert.ok(deep[1] < -1.2 && deep[0] > -2.1);
  const rows = lockers.map((row) => reach([row], 0)).sort(([p], [q]) => q - p);
  assert.equal(rows.length, 3);
  // Between each two are 30 cm of wall, a single door and 30 cm again.
  near(rows[0][0] - rows[1][1], 1.56, 0.02);
  near(rows[1][0] - rows[2][1], 1.5, 0.02);
  // Two rails on each side, which cross the floor on their way down without a step or a gap.
  const anchor = [24.8174, 60.184];
  const above = railsFrom(anchor);
  const below = facesFrom(anchor).filter(({ kind }) => kind === "stairRail");
  for (const { corners } of above) assert.ok(corners.every(([, , up]) => up >= 0));
  for (const { corners } of below) assert.ok(corners.every(([, , up]) => up <= 0));
  const tops = [...above, ...below].filter(({ facing }) => facing[2] === 1);
  assert.equal(above.filter(({ facing }) => facing[2] === 1).length, 4);
  for (const { corners } of tops) {
    const [east, west] = [Math.max, Math.min].map((pick) => {
      const x = pick(...corners.map((corner) => corner[0]));
      return corners.find((corner) => corner[0] === x);
    });
    near((east[2] - west[2]) / (east[0] - west[0]), 0.15 / 0.5, 0.001);
  }
  for (const shape of shapes) {
    const covers = area(inRoom(shape).slice(0, -1));
    assert.ok(covers > LEAST_DRAWN_M2, `${shape.properties.kind} covers ${covers}`);
  }
});

test("opens floor 1 over the staircase down, on the map and in the model", () => {
  const rooms = [STUDIO, OPK];
  const { hole } = stairsDown(1, rooms, [DOWN]);
  assert.equal(groundPieces(palette, 1, [hole])[0].rings.length, 2);
  const model = floorModel(1, rooms, [DOWN], undefined, palette);
  const [west, south] = toMetres(model.anchor, [24.8174, 60.184]);
  const inside = model.faces.filter(({ corners }) => {
    const [x, y] = [0, 1].map((axis) => corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length);
    return x > west + 0.3 && x < west + 4 && y > south + 1 && y < south + 3.7;
  });
  assert.ok(inside.length > 10);
  for (const { corners } of inside) assert.ok(corners.every(([, , up]) => up < 0), "nothing lies over the steps");
  // Floor 2 sees only Piazza's part of floor 1.
  const part = floorModel(1, rooms, [DOWN], undefined, palette, rect(50, 0, 60, 10).coordinates[0].slice(0, -1));
  assert.ok(heights(part)[0] >= 0);
});

test("calls the hallway of floor 3 by the name people use", () => {
  const rooms = [{ ...room("31xx-käytävä", 3, rect(0, 0, 9, 3)), room_number: "31xx-käytävä" }, room("3101", 3, rect(0, 3, 9, 9))];
  const [hallway, other] = withAddedRooms(rooms);
  assert.deepEqual([hallway.title, hallway.room_number], ["31-käytävä", "31-käytävä"]);
  assert.equal(other, rooms[1]);
});

test("makes a room of the accessible WC between the two others across from the library", () => {
  const rooms = [
    room("Helmet", 1, rect(0, 10, 12, 30)),
    room("WC | Miehet", 1, rect(40, 0, 45, 5)),
    { ...room("WC | Miehet", 1, rect(12, 0, 17, 5)), id: "men" },
    { ...room("WC | Naiset", 1, rect(0, 0, 7.6, 5)), id: "women" },
    room("WC | Naiset", 2, rect(5, 8, 10, 9)),
  ];
  const added = withAddedRooms(rooms);
  assert.equal(added.length, rooms.length + 1);
  const wc = added.at(-1);
  assert.equal(wc.title, "WC | Esteetön");
  assert.equal(wc.floor, 1);
  // All that is between them, and as deep as they are.
  const [west, east] = reach([wc], 0);
  near(west, 7.6);
  near(east, 12);
  near(reach([wc], 1)[1], 5);
  near(reach([wc], 1)[0], 0);
  const block = rect(7.6, 0, 12, 5).coordinates;
  const open = (all) =>
    drawnWalls(1, all)(block).reduce(
      (sum, { rings }) => sum - area(rings[0].slice(0, -1).map((corner) => toMetres(rings[0][0], corner))),
      4.4 * 5,
    );
  near(open(added), (4.4 - 0.22) * (5 - 0.11), 0.05);
  near(open(rooms), 0, 0.01);
  // Not twice, and one far away is another WC.
  assert.equal(withAddedRooms(added), added);
  assert.equal(withAddedRooms([...rooms, room("WC | Esteetön", 1, rect(60, 0, 62, 2))]).length, rooms.length + 2);
  assert.equal(withAddedRooms(rooms.slice(1)).length, rooms.length - 1, "no library");
});

test("makes a room of the accessible WC, the solid square beside the men's in Temekäytävä", () => {
  const rooms = [
    { ...room("WC | Miehet", 1, rect(60, 0, 65, 5)), wilma_id: "9" },
    room("Temekäytävä", 1, rect(-10, -3, 25, 0)),
    { ...room("WC | Miehet", 1, rect(10, 0, 17, 5.2)), id: "men" },
  ];
  const [, , , wc, ...more] = withAddedRooms(rooms);
  assert.equal(more.length, 0);
  assert.equal(wc.title, "WC | Esteetön");
  assert.equal(wc.floor, 1);
  assert.ok(wc.id !== "men" && wc.wilma_id === null);
  // West of the men's, behind a pocket that is open to the hallway in the south.
  const [west, east] = reach([wc], 0);
  const [south, north] = reach([wc], 1);
  near(east, 10);
  near(west, 7.4);
  near(south, 2.32);
  near(north, 4.72);

  // Its inside is gone from the block it is in, and the block goes on west of it.
  const block = rect(-10, 2.2, 10, 5).coordinates;
  const left = drawnWalls(1, withAddedRooms(rooms))(block).map(({ rings }) => {
    const shape = [{ geometry: { coordinates: rings } }];
    return [reach(shape, 0), reach(shape, 1)];
  });
  assert.ok(left.length > 1);
  for (const [x, y] of left) {
    const isRound = x[1] < 7.53 || x[0] > 9.88 || y[1] < 2.48 || y[0] > 4.59;
    assert.ok(isRound, `solid at ${x}, ${y}`);
  }
  assert.deepEqual(drawnWalls(1, rooms)(block), [{ rings: block, black: false }], "without the room");
  assert.deepEqual(drawnWalls(2, withAddedRooms(rooms))(block), [{ rings: block, black: false }]);

  // Not twice, and not over one from the editor.
  const once = withAddedRooms(rooms);
  assert.equal(withAddedRooms(once), once);
  const own = [...rooms, room("WC | Esteetön", 1, null)];
  assert.equal(withAddedRooms(own), own);
  assert.equal(withAddedRooms(rooms.slice(0, 1)).length, 1, "no Temekäytävä");
});
