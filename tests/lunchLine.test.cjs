const assert = require("node:assert/strict");
const test = require("node:test");

const { lunchLine, peopleColours } = require("../.expo/lunch-line-test-build/lunchLineCore.js");
const { piazzaModels } = require("../.expo/lunch-line-test-build/piazzaCore.js");
const { entrance } = require("../.expo/lunch-line-test-build/entranceCore.js");
const { floorFurniture } = require("../.expo/lunch-line-test-build/floorFurnitureCore.js");
const { convexPieces } = require("../.expo/lunch-line-test-build/floorModelCore.js");
const { clippedPolygon } = require("../.expo/lunch-line-test-build/mapShapeCore.js");
const { withStraightRooms } = require("../.expo/lunch-line-test-build/straightRoomsCore.js");

// As the map draws it.
const { rooms, features } = withStraightRooms(require("../lib/mapSnapshot.json"));

const ring = rooms.find((room) => room.title === "Ruokalinjasto").geometry.coordinates[0];
const PER_LAT = 111_320;
const perLng = PER_LAT * Math.cos((ring[0][1] * Math.PI) / 180);
const metres = (points) =>
  points.map(([lng, lat]) => [(lng - ring[0][0]) * perLng, (lat - ring[0][1]) * PER_LAT]);
const outline = metres(ring);
const area = (points) =>
  Math.abs(
    points.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = points[(i + 1) % points.length];
      return sum + x * nextY - nextX * y;
    }, 0) / 2,
  );
const isInside = ([x, y]) =>
  outline.slice(1).reduce((inside, [bx, by], i) => {
    const [ax, ay] = outline[i];
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside;
  }, false);
const heads = (shapes) => shapes.filter(({ properties }) => properties.kind.startsWith("skin"));
const middle = (shape) => {
  const points = metres(shape.geometry.coordinates[0]).slice(1);
  return [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
};

test("nobody stands in line without a level, a line or an area", () => {
  for (const level of [null, undefined, 0, 6]) assert.deepEqual(lunchLine(ring, level), []);
  assert.deepEqual(lunchLine(undefined, 4), []);
});

test("a longer queue has more people, and the same number each time", () => {
  const counts = [1, 2, 3, 4, 5].map((level) => heads(lunchLine(ring, level)).length);
  // The queue, and those along the four sides of the two buffets.
  assert.deepEqual(counts, [0 + 8, 14 + 20, 28 + 32, 42 + 36, 54 + 36]);
  assert.deepEqual(lunchLine(ring, 4), lunchLine(ring, 4));
});

/** The drawn pieces of the queue outside, and of the food lines inside. */
const partsOf = (shapes) => {
  const isIn = (shape) => isInside(middle(shape));
  return { inside: shapes.filter(isIn), outside: shapes.filter((shape) => !isIn(shape)) };
};

test("people take food inside Ruokalinjasto and the queue is outside, whichever way round it is drawn", () => {
  for (const drawn of [ring, [...ring].reverse()]) {
    const { inside, outside } = partsOf(heads(lunchLine(drawn, 5)));
    // The first in the queue is already on the way in.
    assert.ok(inside.length >= 36 && inside.length <= 38, `${inside.length}`);
    assert.ok(outside.length >= 52, `${outside.length}`);
  }
});

test("the queue starts at the far end and reaches past Piazza when it is very long", () => {
  const queue = heads(lunchLine(ring, 5)).slice(0, 54).map(middle);
  const east = Math.max(...outline.map(([x]) => x));
  assert.ok(east - queue[0][0] < 3);
  assert.ok(queue[53][1] > 27);
});

test("nobody stands in a table, a buffet, a pillar, a locker, a staircase or a wall", () => {
  const model = piazzaModels(rooms, features)[1];
  const things = [...model.raised, ...entrance(1, rooms).shapes]
    .filter(({ properties }) => !/Shadow|Mat$/.test(properties.kind))
    .map(({ geometry }) => geometry);
  const walls = features
    .filter(({ floor, type }) => floor === 1 && type === "wall")
    .flatMap(({ geometry }) =>
      geometry.type === "MultiPolygon"
        ? geometry.coordinates.map((coordinates) => ({ coordinates }))
        : [geometry],
    );
  const buffets = floorFurniture(1).map(({ ring: counter }) => ({ coordinates: [counter] }));
  const pieces = [...things, ...buffets, ...walls].flatMap(({ coordinates }) =>
    convexPieces(coordinates.map(metres)),
  );
  assert.ok(pieces.length > 500);
  for (const { geometry, properties } of lunchLine(ring, 5)) {
    const [person] = convexPieces([metres(geometry.coordinates[0])]);
    for (const piece of pieces) {
      const shared = clippedPolygon([piece], person);
      assert.ok(!shared || area(shared[0]) < 0.001, properties.kind);
    }
  }
});

test("nobody stands in another person", () => {
  const places = heads(lunchLine(ring, 5)).map(middle);
  places.forEach(([x, y], i) =>
    places.slice(i + 1).forEach(([toX, toY]) => assert.ok(Math.hypot(toX - x, toY - y) > 0.5)),
  );
});

test("every piece is large enough for the map to draw and has a colour", () => {
  const colours = peopleColours({
    skins: ["a", "b", "c"],
    hairs: ["d", "e", "f"],
    shirts: ["g", "h", "i", "j", "k"],
    trousers: "l",
    backpack: "m",
  });
  for (const { geometry, properties } of lunchLine(ring, 5)) {
    assert.ok(area(metres(geometry.coordinates[0])) > 0.02, properties.kind);
    assert.ok(properties.height > properties.base);
    assert.ok(colours[properties.kind]);
  }
});

test("the lighter map has the same people in fewer pieces", () => {
  const [full, light] = [lunchLine(ring, 5), lunchLine(ring, 5, true)];
  assert.deepEqual(heads(light).map(middle), heads(full).map(middle));
  assert.ok(light.length < full.length);
});
