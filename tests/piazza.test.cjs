const assert = require("node:assert/strict");
const { Buffer } = require("node:buffer");
const test = require("node:test");

const {
  isPiazza,
  isPiazzaRailing,
  isWoodenStairs,
  piazzaModel,
  piazzaModels,
} = require("../.expo/piazza-test-build/piazzaCore.js");
const {
  floorOutline,
  isOnOrangeCarpet,
  liftHall,
  orangeCarpet,
  withHoles,
} = require("../.expo/piazza-test-build/floorOutlineCore.js");
const { glbFromFaces } = require("../.expo/piazza-test-build/glbCore.js");

const ORIGIN = [24.819, 60.184];
const PER_LNG = 111_320 * Math.cos((ORIGIN[1] * Math.PI) / 180);
const TILT = (9.3 * Math.PI) / 180;

/** Metres east and north along the building's own walls, which are turned nine degrees. */
function at([east, north]) {
  const x = east * Math.cos(TILT) - north * Math.sin(TILT);
  const y = east * Math.sin(TILT) + north * Math.cos(TILT);
  return [ORIGIN[0] + x / PER_LNG, ORIGIN[1] + y / 111_320];
}
function back([lng, lat]) {
  const x = (lng - ORIGIN[0]) * PER_LNG;
  const y = (lat - ORIGIN[1]) * 111_320;
  return [x * Math.cos(TILT) + y * Math.sin(TILT), -x * Math.sin(TILT) + y * Math.cos(TILT)];
}
const ring = (...points) => [...points, points[0]].map(at);
const rect = (west, south, east, north) =>
  ring([west, north], [west, south], [east, south], [east, north]);
const span = (points, axis) => {
  const values = points.map((point) => back(point)[axis]);
  return [Math.min(...values), Math.max(...values)];
};
const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 0.02, `${message ?? ""} ${actual} is not ${expected}`);

/** Drawn off its place and a little under the balcony, as in the map data. */
const HALL = rect(0, -11.75, 14.2, 0);
const WEST_STAIRS = "0af01843-2ac0-4701-a3fc-65e9db71c393";
const RAILING_IDS = [
  "37e43d39-e2c8-4d9d-8479-db97eba55b4b",
  "7d485ab2-eb1c-4b2b-be5c-80f58b77f769",
  "acfaf54e-93c9-48ef-91b5-7793413ecf9a",
];

const item = (id, floor, coordinates) => ({
  id,
  floor,
  geometry: { type: "Polygon", coordinates: [coordinates] },
});
const room = (title, coordinates, floor = 1) => ({ ...item(title, floor, coordinates), title });
const ROOMS = [room("Fysiikka", rect(20, 0, 30, 5)), room("Piazza", HALL)];
/** As on the map: air between the railing and the staircase, more of it in the east. */
const FEATURES = [
  item(WEST_STAIRS, 1, rect(-5, -7, -3, 4)),
  item("bf0fb6fc-1ec1-40ce-b473-faaa269e15b4", 1, rect(20, -7, 22, 4)),
  item("84ddd398-12e6-4c4d-9e39-8be4ffc88e5f", 2, rect(-5, -7, -3, 4)),
  item("40e170bc-057e-439e-958e-62b97b04af63", 2, rect(20, -7, 22, 4)),
  item(RAILING_IDS[0], 2, rect(-5.4, -11, -5.2, 10)),
  item(RAILING_IDS[1], 2, rect(-5.4, 9.8, 23, 10)),
  item(RAILING_IDS[2], 2, rect(-5.4, -11, 23, -10.8)),
];
/** The first line of the grid south of the opening's north side, where Piazza starts. */
const NORTH = 10 + 0.47 - 7.15;
const ground = piazzaModel(1, ROOMS, FEATURES);
const balcony = piazzaModel(2, ROOMS, FEATURES);
const ofKind = (shapes, ...kinds) =>
  shapes.filter((shape) => kinds.includes(shape.properties.kind));
const outline = (shape) => shape.geometry.coordinates[0];
const kinds = (items) => [...new Set(items.map((entry) => (entry.properties ?? entry).kind))].sort();
const centre = (shape) => [0, 1].map((axis) => {
  const [low, high] = span(outline(shape), axis);
  return (low + high) / 2;
});
/** The corners of a model's face along the building's walls, from the hall's south-west corner. */
const placed = (model, face) => {
  const [east, north] = back(model.anchor);
  return face.corners.map(([x, y, up]) => [
    east + x * Math.cos(TILT) + y * Math.sin(TILT),
    north - x * Math.sin(TILT) + y * Math.cos(TILT),
    up,
  ]);
};
const range = (points, axis) => {
  const values = points.map((point) => point[axis]);
  return [Math.min(...values), Math.max(...values)];
};
const level = (points) => {
  const [low, high] = range(points, 2);
  return high - low < 1e-6;
};

test("knows Piazza, its staircases and its railings", () => {
  assert.equal(isPiazza("Piazza "), true);
  assert.equal(isPiazza("Ruokalinjasto"), false);
  assert.equal(isPiazza(null), false);
  assert.equal(isWoodenStairs(WEST_STAIRS), true);
  assert.equal(isWoodenStairs(WEST_STAIRS.toUpperCase()), true);
  assert.equal(isWoodenStairs(undefined), false);
  assert.equal(isPiazzaRailing(RAILING_IDS[0]), true);
  assert.equal(isPiazzaRailing(WEST_STAIRS), false);
});

test("the pit goes down in four steps from the north, west and east, and is open to the south", () => {
  const treads = ground.sunken
    .filter((face) => face.kind === "wood")
    .map((face) => placed(ground, face))
    .filter(level);
  const depths = [...new Set(treads.map((tread) => -tread[0][2].toFixed(2)))].sort((a, b) => a - b);
  assert.deepEqual(depths.map(Math.abs), [0, 0.24, 0.48, 0.72, 0.96]);

  const reach = depths.map((depth) =>
    treads.filter((tread) => Math.abs(tread[0][2] + depth) < 0.01).flat(),
  );
  reach.forEach((points) => near(range(points, 1)[0], -11, "south edge"));
  for (let i = 1; i < reach.length; i++) {
    assert.ok(range(reach[i], 0)[0] > range(reach[i - 1], 0)[0]);
    assert.ok(range(reach[i], 0)[1] < range(reach[i - 1], 0)[1]);
    assert.ok(range(reach[i], 1)[1] < range(reach[i - 1], 1)[1]);
  }
  near(range(reach[0], 1)[1], NORTH - 5.3, "the deck north of the pit");
});

test("the pit fills the hole in the floor and stays under it", () => {
  const points = ground.sunken.flatMap((face) => placed(ground, face));
  near(range(points, 2)[1], 0, "nothing sticks up through the floor");
  for (const axis of [0, 1]) {
    const [low, high] = span(ground.hole, axis);
    const [from, to] = range(points, axis);
    assert.ok(from < low + 0.02 && to > high - 0.02);
  }
});

test("shows floor 1 itself through the opening, some way in under the balcony", () => {
  assert.equal(ground.under, undefined);
  for (const axis of [0, 1]) {
    const [low, high] = span(balcony.hole, axis);
    const [from, to] = span(balcony.under, axis);
    near(low - from, 6);
    near(to - high, 6);
  }
});

test("on floor 1 the deck has the same hole as the floor", () => {
  const deck = ofKind(ground.flat, "wood")[0].geometry.coordinates;
  assert.equal(deck.length, 2);
  assert.deepEqual([...deck[1]].reverse(), ground.hole);
});

test("centres Piazza on the middle pillar and ends it where the hallway of floor 2 begins", () => {
  const middle = ofKind(balcony.raised, "column")
    .filter((shape) => outline(shape).length === 5 && span(outline(shape), 1)[0] > 9)
    .map((shape) => centre(shape)[0])
    .sort((a, b) => a - b);
  assert.equal(middle.length, 5);
  for (const model of [ground, balcony]) {
    const [west, east] = span(model.deck, 0);
    near((west + east) / 2, middle[2], "centre");
    near(west, middle[1], "west");
    near(east, middle[3], "east");
    near(span(model.deck, 1)[0], -11, "south");
  }
  near(span(balcony.hole, 1)[0], span(balcony.deck, 1)[0], "the balcony's edge");
  // Without the railings nothing says where the hallway is.
  near(span(piazzaModel(1, ROOMS, []).deck, 1)[0], -11.75, "as drawn");
});

test("draws the outline the same from whichever corner it starts", () => {
  const [a, b, c, d] = HALL;
  for (const other of [[c, d, a, b, c], [a, d, c, b, a]]) {
    assert.deepEqual(piazzaModel(1, [room("Piazza", other)], FEATURES), ground);
  }
});

test("leaves an outline it does not recognise as an ordinary room", () => {
  for (const other of [ring([0, 10], [0, 0], [14, 0], [14, 6], [8, 10]), rect(0, 0, 5, 5), undefined]) {
    assert.equal(piazzaModel(1, [room("Piazza", other)], []), null);
  }
  const broken = [item(WEST_STAIRS, 1, [[24.8, "60"]])];
  assert.deepEqual(ofKind(piazzaModel(1, ROOMS, broken).raised, "tread", "side"), []);
});

test("a staircase climbs to the south, and its underside climbs with it", () => {
  const west = ofKind(ground.raised, "tread").filter((shape) => span(outline(shape), 0)[1] < 0);
  const tops = west.map((shape) => shape.properties.height);
  const bases = west.map((shape) => shape.properties.base);
  assert.deepEqual(tops, [...tops].sort((a, b) => a - b));
  assert.deepEqual(bases, [...bases].sort((a, b) => a - b));
  assert.equal(bases[0], 0);
  near(bases.at(-1), 1.8 - 0.25, "the air under the top landing");
  assert.equal(tops.filter((top) => top === 0.9).length, 1);
  near(span(outline(west.at(-1)), 1)[0], -7, "top");
  assert.ok(span(outline(west[0]), 1)[1] > 3.3);
});

test("brings the railing to the staircases and leaves a gap where you step off", () => {
  near(span(balcony.hole, 0)[0], -5, "west side");
  near(span(balcony.hole, 0)[1], 22, "east side");
  near(span(balcony.hole, 1)[1], 10, "north side");
  near(span(balcony.hole, 1)[0], -11, "south side");

  const railings = ofKind(balcony.raised, "railing").map(outline);
  assert.equal(railings.length, 6);
  const west = railings.filter((piece) => span(piece, 0)[1] < -4.8).map((piece) => span(piece, 1));
  assert.equal(west.length, 2);
  near(west[0][0], 4 - 0.765 * 11, "the railing ends at the top step");
  near(west[1][1], -7, "and goes on after the landing");
});

test("runs the wooden rail between the glass and the pillars without a break", () => {
  const glass = ofKind(balcony.raised, "railing").map(outline);
  const wood = ofKind(balcony.raised, "handrail").map(outline);
  const pillars = ofKind(balcony.raised, "column")
    .map(outline)
    .filter((points) => points.length === 5);
  assert.equal(wood.length, glass.length, "open at the staircases only");

  const apart = (a, b) =>
    Math.max(
      ...[0, 1].map((axis) => {
        const [low, high] = span(a, axis);
        const [from, to] = span(b, axis);
        return Math.max(from - high, low - to);
      }),
    );
  for (const pillar of pillars) {
    near(Math.min(...glass.map((pane) => apart(pane, pillar))), 0.05, "from the glass");
    assert.ok(Math.min(...wood.map((rail) => apart(rail, pillar))) > 0.005, "clear of the rail");
  }
  const long = wood.find((rail) => span(rail, 1)[0] > 9);
  near(span(long, 0)[1] - span(long, 0)[0], 27 + 2 * 0.16, "one piece along the north side");
  for (const { properties } of ofKind(balcony.raised, "handrail")) {
    assert.ok(properties.base > 0 && properties.height < 0.9, "under the edge of the glass");
  }
});

test("sets the pillars round the opening, behind the railing on floor 2", () => {
  const square = (shape) => outline(shape).length === 5;
  const upstairs = ofKind(balcony.raised, "column").filter(square);
  assert.equal(upstairs.length, 12);
  const [west, east] = span(balcony.hole, 0);
  const [south, north] = span(balcony.hole, 1);
  for (const pillar of upstairs) {
    const [x, y] = centre(pillar);
    assert.ok(x < west || x > east || y < south || y > north, `${x}, ${y} is in the opening`);
  }

  const downstairs = ofKind(ground.raised, "column").filter(square);
  assert.equal(downstairs.length, 11);
  for (const pillar of downstairs) {
    const [x, y] = centre(pillar);
    const [west, east] = span(ground.deck, 0);
    const [south, north] = span(ground.deck, 1);
    assert.ok(
      x < west || x > east || y < south || y > north,
      `${x}, ${y} is on the deck or in the pit`,
    );
  }
});

test("lines the round columns up with the square pillars", () => {
  const columns = ofKind(ground.raised, "column");
  const pillars = columns.filter((shape) => outline(shape).length === 5).map(centre);
  const round = columns.filter((shape) => outline(shape).length > 5).map(centre);
  assert.equal(round.length, 4);
  for (const [x, y] of round) {
    assert.ok(pillars.some(([east]) => Math.abs(east - x) < 0.05), `${x} is on no line`);
    assert.ok(pillars.some(([, north]) => Math.abs(north - y) < 0.05), `${y} is on no line`);
  }
});

test("stands the pillars of floor 2 on those of the floor below, but for those inside a room there", () => {
  const square = (shape) => outline(shape).length === 5;
  const places = (model) => ofKind(model.raised, "column").filter(square).map(centre);
  const downstairs = places(ground);
  const inRoom = ([x, y]) => x > 21 && y > -5;
  assert.equal(places(balcony).filter(inRoom).length, 3);
  assert.equal(downstairs.filter(inRoom).length, 0);
  for (const [x, y] of places(balcony).filter((place) => !inRoom(place))) {
    assert.ok(downstairs.some(([east, north]) => Math.hypot(east - x, north - y) < 0.01));
  }
});

const HALL_CHAIRS = ["chairWhite", "chairRed", "chairOrange"];
const CHAIRS = [...HALL_CHAIRS, "chairYellow", "chairGrey"];
const box = (shape) => [...span(outline(shape), 0), ...span(outline(shape), 1)];
/** Things that only touch, as the round tables do the glass, do not overlap. */
const TOUCH = 0.001;
const overlap = ([w, e, s, n], [west, east, south, north]) =>
  w + TOUCH < east && west + TOUCH < e && s + TOUCH < north && south + TOUCH < n;

test("closes the end of a staircase and lets you off on the side away from Piazza", () => {
  const sides = ofKind(ground.raised, "side").map(box);
  // The stairs climb to the south, so the landing's end is the southern one.
  for (const [west, east, outside] of [[-5, -3, -4.95], [20, 22, 21.95]]) {
    const covers = (x, y) => sides.some(([w, e, s, n]) => w < x && x < e && s < y && y < n);
    assert.ok(covers((west + east) / 2, -6.95), "the end is open");
    assert.ok(covers(west + east - outside, -5.5), "the side towards Piazza is open");
    assert.ok(!covers(outside, -5.5), "the way off is blocked");
  }
});

test("puts a wall between the pillars by the western staircase and glass south of Piazza", () => {
  const pillars = ofKind(ground.raised, "column").map(box);
  const walls = ofKind(ground.raised, "wall").map(box);
  const glass = ofKind(ground.raised, "railing").map(box);
  assert.equal(walls.length, 1);
  assert.equal(glass.length, 2);
  // From one pillar to the next: a little longer, and each piece reaches into two of them.
  const [west, east, south, north] = walls[0];
  const longer = [west, east, south - 0.05, north + 0.05];
  assert.equal(pillars.filter((pillar) => overlap(pillar, longer)).length, 2);
  assert.ok(east < -5, "the wall runs into the staircase");
  // As thick and as tall as the two, so that the three look like one piece.
  const [pillar] = pillars.filter((other) => overlap(other, longer));
  near(west, pillar[0]);
  near(east, pillar[1]);
  const [height, tall] = ["wall", "column"].map((kind) => ofKind(ground.raised, kind)[0].properties.height);
  assert.equal(height, tall);
  for (const [w, e, s, n] of glass) {
    assert.equal(pillars.filter((pillar) => overlap(pillar, [w - 0.05, e + 0.05, s, n])).length, 2);
    assert.ok(n < -10.8, "the glass stands on Piazza");
  }
  assert.equal(ofKind(balcony.raised, "wall").length, 0);
});

test("sets round tables with three or four chairs by the northern pillars of floor 2", () => {
  assert.equal(ofKind(ground.raised, "roundTable").length, 0);
  const north = ofKind(balcony.raised, "column").map(centre).filter(([, y]) => y > 9);
  const columns = north.map(([x]) => x).sort((a, b) => a - b);
  // The leg is under the top and has the same middle.
  const tables = ofKind(balcony.raised, "roundTable")
    .filter((shape) => outline(shape).length > 5)
    .map(centre)
    .sort((a, b) => a[0] - b[0]);
  assert.equal(columns.length, 5);
  assert.equal(tables.length, 8);
  const chairs = ofKind(balcony.raised, ...CHAIRS)
    .filter((shape) => shape.properties.base < 0.2)
    .map(centre);
  // Yellow and grey ones up here, as many of each, and only here.
  assert.equal(chairs.length, 28);
  for (const kind of ["chairYellow", "chairGrey"]) {
    assert.equal(ofKind(balcony.raised, kind).length, chairs.length);
    assert.equal(ofKind(ground.raised, kind).length, 0);
  }
  const [, glass] = span(balcony.hole, 1);
  // Two to a gap, one by either pillar.
  tables.forEach(([x, y], i) => {
    const gap = Math.floor(i / 2);
    const pillar = i % 2 ? columns[gap + 1] : columns[gap];
    assert.ok(columns[gap] < x && x < columns[gap + 1], "not in its gap");
    assert.ok(Math.abs(x - pillar) < 1.5, "not beside its pillar");
    assert.ok(y > glass, "over the edge");
    const seats = chairs.filter((chair) => Math.hypot(chair[0] - x, chair[1] - y) < 0.7);
    assert.ok(seats.length === 3 || seats.length === 4, `${seats.length} chairs`);
  });
});

test("stands the round tables up against the glass, with no chair between", () => {
  const tops = ofKind(balcony.raised, "roundTable").filter((shape) => outline(shape).length > 5);
  const touching = (shape, ring) => {
    const [, , south] = box(shape);
    return Math.abs(south - ring) < 0.03;
  };
  // The northern pane: the one that runs along the whole opening on that side.
  const pane = ofKind(balcony.raised, "railing")
    .map(box)
    .filter(([w, e, , n]) => e - w > 20 && n > 5)[0];
  for (const top of tops) assert.ok(touching(top, pane[3]), `${box(top)} is off the glass`);
  for (const chair of ofKind(balcony.raised, ...CHAIRS)) assert.ok(box(chair)[2] > pane[3]);
});

test("sets out the long tables as they were drawn on the map", () => {
  const tops = ofKind(ground.raised, "table")
    .filter((shape) => shape.properties.base > 0)
    .map(box);
  const [west, east, , north] = [...span(ground.deck, 0), ...span(ground.deck, 1)];
  const where = (test) => tops.filter(([w, e, s, n]) => test((w + e) / 2, (s + n) / 2));
  const isDeck = (x, y) => x > west && x < east && y < north;
  assert.equal(tops.length, 46);
  const beside = where((x, y) => x < west && x > -2 && y < north);
  assert.equal(beside.length, 6);
  // Under either staircase, and none along its lower part.
  const [western, eastern] = [where((x) => x < -2), where((x, y) => x > east && x < 25 && y < north)];
  assert.equal(western.length, 4);
  for (const [w, , , n] of western) assert.ok(w > -5 && w < -4.5 && n < 1);
  // Level with the row between them and Piazza, from its southern end.
  const southOf = (tables) => tables.map(([, , s]) => s).sort((a, b) => a - b);
  southOf(western).forEach((south, i) => near(south, southOf(beside)[i], "out of line"));
  assert.equal(eastern.length, 3);
  for (const [, e, , n] of eastern) assert.ok(e < 22.2 && e > 21.5 && n < -1);
  // In the corner by the canteen, with the hallway from the pillars to the rooms left free.
  const corner = where((x) => x > 25);
  const pillar = ofKind(ground.raised, "column").map(box).find(([w, , , n]) => w > 21 && n < -10);
  assert.equal(corner.length, 3);
  for (const [, , , n] of corner) assert.ok(n < pillar[2]);
  // On the deck and north of it, every table has another one end to end with it.
  for (const [rows, count] of [[where(isDeck), 7], [where((x, y) => y > north), 8]]) {
    rows.sort((a, b) => a[2] - b[2]);
    assert.equal(rows.length, 2 * count);
    for (const table of rows.slice(0, count)) {
      const other = rows.slice(count).find(([w]) => Math.abs(w - table[0]) < 0.05);
      near(other[2], table[3], "the two tables do not meet");
    }
  }
  // The place in the north-east corner is empty: the row reaches further west than east of the middle.
  const row = where((x, y) => y > north);
  const middle = (west + east) / 2;
  assert.ok(middle - Math.min(...row.map(([w]) => w)) > Math.max(...row.map(([, e]) => e)) - middle + 2);
});

test("lays the shadows on the floor as solid sheets, under everything else", () => {
  const [stairs, tables, deck] = ["stairShadow", "tableShadow", "deckShadow"].map((kind) =>
    ofKind(ground.raised, kind),
  );
  assert.equal(stairs.length, 2);
  // One to a table, in the colour of the wood on the deck and of the stone beside it.
  assert.equal(deck.length, 14);
  assert.equal(tables.length, 46 - 14);
  const wood = [...span(ground.deck, 0), ...span(ground.deck, 1)];
  for (const shadow of deck) assert.ok(overlap(box(shadow), wood));
  for (const shadow of tables) assert.ok(!overlap(box(shadow), wood));
  assert.equal(ofKind(balcony.raised, "tableShadow").length, 8);
  for (const shadow of [...stairs, ...tables, ...deck]) {
    assert.equal(shadow.properties.base, 0);
    assert.ok(shadow.properties.height < 0.05);
  }
});

test("sets two sofas against the glass between the pillars of the north-west corner", () => {
  const parts = ofKind(balcony.raised, "sofa");
  const seats = parts.filter((shape) => shape.properties.base === 0).map(box);
  assert.equal(seats.length, 2);
  // Each has a back and two arms, and all of them stand on the seat.
  assert.equal(parts.length, 2 * 4);
  const backs = parts.filter((shape) => box(shape)[3] - box(shape)[2] > 2 && shape.properties.base > 0).map(box);
  assert.equal(backs.length, 2);
  const glass = ofKind(balcony.raised, "railing")
    .map(box)
    .filter(([w, e, s, n]) => w < -5 && e < 0 && n - s > 5 && n > 5)[0];
  for (const [, e] of [...seats, ...backs]) near(e, glass[0], "off the glass");
  for (const [w] of seats) assert.ok(glass[0] - w > 0.7 && glass[0] - w < 1);
  // One after the other between the corner's pillar and the next one south.
  const [south, north] = seats.sort((a, b) => a[2] - b[2]);
  assert.ok(north[2] - south[3] > 0.3);
  const pillars = ofKind(balcony.raised, "column").map(box).filter(([w]) => w < glass[0]);
  assert.ok(pillars.some(([, , s]) => s > north[3] && s < north[3] + 1));
  assert.ok(pillars.some(([, , , n]) => n < south[2] && n > south[2] - 1));
  assert.equal(ofKind(ground.raised, "sofa").length, 0);
});

test("stands the lockers of floor 2 behind the pillars and beside Datanurkka", () => {
  const groups = ofKind(balcony.raised, "locker").map(box);
  assert.equal(groups.length, 6);
  const columns = ofKind(balcony.raised, "column").map(box);
  const glass = [...span(balcony.hole, 0), ...span(balcony.hole, 1)];
  // Straight out from three pillars behind Piazza, and from one in the west.
  const behind = groups.filter(([, , , n]) => n < glass[2]);
  const beside = groups.filter(([, e]) => e < glass[0]);
  assert.deepEqual([behind.length, beside.length], [3, 1]);
  for (const [w, e, s, n] of behind) {
    assert.ok(columns.some(([cw, ce, cs]) => Math.abs(cw + ce - w - e) < 0.05 && Math.abs(cs - n) < 0.05));
    // The hallway is 4.5 metres wide there.
    assert.ok(glass[2] - s > 4.5 * 0.5 && glass[2] - s < 4.5 * 0.6);
  }
  for (const [w, , s, n] of beside) {
    assert.ok(columns.some(([, , cs, cn]) => Math.abs(cs + cn - s - n) < 0.05));
    assert.ok(glass[0] - w > 5.1 * 0.5 && glass[0] - w < 5.1 * 0.6);
  }
  // Two in a line along Datanurkka, with room to walk between them.
  const line = groups.filter(([w]) => w > glass[1]).sort((a, b) => b[2] - a[2]);
  assert.equal(line.length, 2);
  assert.ok(line[0][2] - line[1][3] > 2);
  // Lockers back to back, so all of them are as deep as two.
  // The two by Datanurkka are a hair askew, which their boxes add to.
  for (const [w, e, s, n] of groups) assert.ok(Math.abs(Math.min(e - w, n - s) - 1.22) < 0.03);
  // Each is one solid piece, with lines on it between the doors.
  const lines = ofKind(balcony.raised, "lockerEdge").map(box);
  for (const group of groups) assert.ok(lines.filter((line) => overlap(line, group)).length > 2);
  assert.equal(ofKind(ground.raised, "locker", "lockerEdge").length, 0);
});

test("furnishes the hall without standing anything in the way", () => {
  for (const model of [ground, balcony]) {
    const pieces = ofKind(model.raised, "table", "roundTable", "locker", "sofa", ...CHAIRS);
    const solid = ofKind(model.raised, "column", "wall", "railing", "side", "tread");
    assert.ok(pieces.length > 50);
    // The pit on floor 1, and the whole opening on floor 2.
    const hole = [...span(model.hole, 0), ...span(model.hole, 1)];
    for (const piece of pieces) {
      assert.ok(!overlap(box(piece), hole), `in the hole at ${box(piece)}`);
      const blocked = solid.some(
        (other) =>
          // A table can stand under the stairs, if it is lower than they are.
          other.properties.base < piece.properties.height && overlap(box(piece), box(other)),
      );
      assert.ok(!blocked, `in the way at ${box(piece)}`);
    }
  }
});

test("draws the hall on its own floor and the opening on the one above", () => {
  assert.equal(ground.fromAbove, false);
  assert.deepEqual(kinds(ground.sunken), ["gap", "wood", "woodSide"]);
  assert.deepEqual(kinds(ground.flat), ["wood"]);
  assert.deepEqual(
    kinds(ground.raised),
    [
      ...["column", "nosing", "railing", "side", "table", "tread", "wall"],
      ...["deckShadow", "stairShadow", "tableShadow", ...HALL_CHAIRS],
    ].sort(),
  );

  assert.equal(balcony.fromAbove, true);
  // Neither the hall nor the staircases: those are floor 1's own.
  assert.deepEqual(balcony.sunken, []);
  assert.deepEqual(kinds(balcony.flat), []);
  assert.deepEqual(
    kinds(balcony.raised),
    [
      ...["column", "handrail", "locker", "lockerEdge", "railing", "roundTable"],
      ...["sofa", "tableShadow", "chairYellow", "chairGrey"],
    ].sort(),
  );

  assert.deepEqual(piazzaModels(ROOMS, FEATURES), { 1: ground, 2: balcony });
  assert.deepEqual(piazzaModels([], FEATURES), {});
  assert.equal(piazzaModel(3, ROOMS, FEATURES), null);
  // The railings drawn again under new ids: floor 2 is an ordinary floor.
  assert.equal(piazzaModel(2, ROOMS, []), null);
});

test("writes the model as a GLB file that holds together", () => {
  const faces = [
    { corners: [[0, 0, 0], [2, 0, 0], [2, 3, 0], [0, 3, -1]], colours: Array(4).fill("#ff8000") },
  ];
  const bytes = glbFromFaces(faces);
  const file = Buffer.from(bytes);
  assert.equal(file.toString("ascii", 0, 4), "glTF");
  assert.equal(file.readUInt32LE(4), 2);
  assert.equal(file.readUInt32LE(8), file.length);
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.toString("ascii", 20, 20 + jsonLength));
  const binary = file.subarray(28 + jsonLength);
  assert.equal(binary.length, json.buffers[0].byteLength);

  const [position, colour, index] = json.accessors;
  assert.deepEqual([position.count, colour.count, index.count], [4, 4, 6]);
  // Up is the second axis, and north is away from you along the third.
  assert.deepEqual(position.min, [0, -1, -3]);
  assert.deepEqual(position.max, [2, 0, 0]);
  const first = json.bufferViews[1].byteOffset;
  near(binary.readFloatLE(first), 1, "red");
  near(binary.readFloatLE(first + 4), 0.216, "half green, as linear light");
  near(binary.readFloatLE(first + 8), 0, "blue");
});

test("has a closed outline for every floor of the school", () => {
  for (const floor of [0, 1, 2, 3, 4]) {
    const edge = floorOutline(floor);
    assert.ok(edge.length > 6);
    assert.deepEqual(edge[0], edge.at(-1));
    for (const [lng, lat] of edge) {
      assert.ok(lng > 24.815 && lng < 24.822 && lat > 60.182 && lat < 60.186);
    }
  }
  assert.equal(floorOutline(7), null);
});

test("has stone round the lifts on the carpeted floors only", () => {
  assert.equal(liftHall(0), null);
  assert.equal(liftHall(1), null);
  for (const floor of [2, 3, 4]) {
    const edge = liftHall(floor);
    assert.deepEqual(edge[0], edge.at(-1));
  }
});

test("lays the orange carpet from the women's WC to the room beside Editointi", () => {
  for (const floor of [0, 2, 3, 4]) {
    assert.equal(orangeCarpet(floor), null);
    assert.equal(isOnOrangeCarpet(floor, [24.8176, 60.1839]), false);
  }
  const edge = orangeCarpet(1);
  assert.deepEqual(edge[0], edge.at(-1));
  // Temekäytävä, Temenurkka, and the corridors west, north and east of the large block.
  for (const place of [
    [24.8179, 60.183926],
    [24.8173, 60.1839],
    [24.81747, 60.184],
    [24.8178, 60.184176],
    [24.818156, 60.1841],
  ]) {
    assert.ok(isOnOrangeCarpet(1, place), `stone at ${place}`);
  }
  // The corridor past the WC, the one by 1534, Piazza, and outside the school.
  for (const place of [
    [24.818192, 60.183948],
    [24.81835, 60.18397],
    [24.8193, 60.18395],
    [24.8176, 60.1837],
  ]) {
    assert.ok(!isOnOrangeCarpet(1, place), `carpet at ${place}`);
  }
});

test("a hole runs the other way round from the outline it is cut in", () => {
  const area = (points) =>
    points.slice(1).reduce((sum, [x, y], i) => sum + points[i][0] * y - x * points[i][1], 0);
  const square = [[0, 0], [9, 0], [9, 9], [0, 9], [0, 0]];
  const hole = [[2, 2], [4, 2], [4, 4], [2, 4], [2, 2]];
  for (const outer of [square, [...square].reverse()]) {
    for (const inner of [hole, [...hole].reverse()]) {
      const [first, second] = withHoles(outer, [inner]);
      assert.ok(area(first) * area(second) < 0);
    }
  }
  assert.deepEqual(withHoles(square), [square]);
});
