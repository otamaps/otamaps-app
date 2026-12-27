const assert = require("node:assert/strict");
const test = require("node:test");

const { floorFurniture } = require("../.expo/floor-furniture-test-build/floorFurnitureCore.js");
const { convexPieces, floorModel, WALL_HEIGHT_M } = require("../.expo/floor-furniture-test-build/floorModelCore.js");
const { isMainStairs, liftHallParts, stairwell } = require("../.expo/floor-furniture-test-build/liftHallCore.js");
const { drawnWalls } = require("../.expo/floor-furniture-test-build/roomFrontCore.js");
const { clippedPolygon } = require("../.expo/floor-furniture-test-build/mapShapeCore.js");
const { STOREY_M, toMetres } = require("../.expo/floor-furniture-test-build/piazzaCore.js");
const { withStraightRooms } = require("../.expo/floor-furniture-test-build/straightRoomsCore.js");

// As the map draws it.
const { rooms, features } = withStraightRooms(require("../lib/mapSnapshot.json"));

const parts = floorFurniture(4);
const ORIGIN = [24.818738, 60.18379];
const metres = (ring) => ring.map((point) => toMetres(ORIGIN, point));
const area = (ring) =>
  Math.abs(
    ring.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = ring[(i + 1) % ring.length];
      return sum + x * nextY - nextX * y;
    }, 0) / 2,
  );
/** How many square metres of a shape on the map lie under a piece of furniture. */
const shared = (geometry, ring) =>
  convexPieces(geometry.coordinates.map(metres)).reduce((sum, piece) => {
    const [clip] = convexPieces([metres(ring)]);
    const part = clippedPolygon([piece], clip);
    return sum + (part ? area(part[0]) : 0);
  }, 0);

test("stands two buffets with food inside Ruokalinjasto and the bread table outside it, clear of the walls", () => {
  const buffet = floorFurniture(1);
  // Each is two counters, with a gap after the salads.
  assert.equal(buffet.filter(({ kind }) => kind === "buffet").length, 4);
  const { geometry: room } = rooms.find(({ title }) => title === "Ruokalinjasto");
  const walls = features.filter(({ floor, type }) => floor === 1 && type === "wall");
  const top = metres(buffet.findLast(({ kind }) => kind === "woodenTable").ring).slice(1);
  const [tableX, tableY] = [0, 1].map((axis) => top.reduce((sum, point) => sum + point[axis], 0) / 4);
  for (const { kind, ring, base, top } of buffet) {
    const size = area(metres(ring));
    // The map leaves out what is smaller.
    assert.ok(size > 0.02 && top > base, kind);
    if (shared(room, ring) === 0) {
      const [x, y] = metres(ring)[0];
      assert.ok(Math.hypot(x - tableX, y - tableY) < 1.3, `${kind} is outside and not on the bread table`);
    } else assert.ok(size - shared(room, ring) < 0.001, `${kind} is partly outside`);
    for (const { geometry } of walls) assert.ok(shared(geometry, ring) < 0.001, `${kind} is in a wall`);
  }
});

test("furnishes floors 1, 3 and 4 only", () => {
  for (const floor of [0, 2, 5]) assert.deepEqual(floorFurniture(floor), []);
  assert.ok(parts.length > 100);
});

test("stands nothing in a wall", () => {
  const walls = features.filter(({ floor, type }) => floor === 4 && type === "wall");
  assert.ok(walls.length > 50);
  for (const { kind, ring } of parts) {
    for (const { id, geometry } of walls) {
      const inWall = shared(geometry, ring);
      assert.ok(inWall < 0.02, `${kind} is ${inWall.toFixed(3)} m² into wall ${id}`);
    }
  }
});

test("stands the pillars, the coat shelves, the wall bars and the sofas in the green hallways of floor 3", () => {
  const hallway = floorFurniture(3);
  // As drawn: the wall that was across 31-käytävä is taken out of the map data.
  const drawn = drawnWalls(3, rooms);
  const walls = features
    .filter(({ floor, type }) => floor === 3 && type === "wall")
    .flatMap(({ id, geometry }) =>
      drawn(geometry.coordinates).map(({ rings }) => ({ id, geometry: { coordinates: rings } })),
    );
  for (const { kind, ring, top } of hallway) {
    assert.ok(top <= WALL_HEIGHT_M, `${kind} is ${top} m high`);
    for (const { id, geometry } of walls) {
      const inWall = shared(geometry, ring);
      assert.ok(inWall < 0.02, `${kind} is ${inWall.toFixed(3)} m² into wall ${id}`);
    }
    const others = rooms.filter(({ floor, title }) => floor === 3 && !/käytävä/.test(title));
    for (const { room_number, geometry } of others) {
      const inRoom = shared(geometry, ring);
      assert.ok(inRoom < 0.02, `${kind} is ${inRoom.toFixed(3)} m² into ${room_number}`);
    }
  }
  // The shelves and the two short walls reach the window wall of their hallway.
  const windowWalls = walls.filter(({ id }) => /^(045b0a95|b0044ef6)/.test(id));
  for (const kind of ["coatShelfInside", "partition"]) {
    for (const { ring } of hallway.filter((part) => part.kind === kind)) {
      assert.ok(windowWalls.some(({ geometry }) => shared(geometry, ring) > 0), `${kind} stands clear`);
    }
  }
  // Nothing of the wall that was drawn across 31-käytävä sticks out of the window wall.
  for (const { geometry } of walls.filter(({ id }) => /^(100aa56a|e5771080)/.test(id))) {
    const left = area(metres(geometry.coordinates[0]));
    const hidden = windowWalls.reduce((sum, wall) => sum + shared(wall.geometry, geometry.coordinates[0]), 0);
    assert.ok(left - hidden < 0.01, `${(left - hidden).toFixed(3)} m² of the drawn wall is left`);
  }
  const count = (kind) => hallway.filter((part) => part.kind === kind).length;
  assert.deepEqual([count("coatShelfInside"), count("pillar"), count("partition"), count("blackSofaSeat")], [3, 2, 2, 2]);
});

test("puts everything in the room it was drawn in", () => {
  const inRoom = (find, kind) => {
    const room = rooms.filter(({ floor }) => floor === 4).find(find);
    return parts.filter(
      (part) => part.kind === kind && shared(room.geometry, part.ring) > area(metres(part.ring)) * 0.9,
    ).length;
  };
  const all = (kind) => parts.filter((part) => part.kind === kind).length;
  assert.equal(inRoom(({ room_number }) => room_number === "Kirjasto", "shelf"), all("shelf"));
  assert.equal(inRoom(({ title }) => title === "Keittiö", "fridge"), 1);
  const wcs = rooms.filter(({ floor, title }) => floor === 4 && title === "WC");
  // Two parts to each toilet, and six toilets in either WC.
  assert.deepEqual(wcs.map(({ id }) => inRoom((room) => room.id === id, "toilet")).sort(), [12, 12]);
});

test("keeps the furniture lower than the walls and gives every kind a colour", () => {
  for (const { kind, base, top } of parts) {
    assert.ok(top < WALL_HEIGHT_M && base >= 0 && (kind === "shadow" || top > base), kind);
  }
  const used = new Set();
  const palette = new Proxy({ floors: {} }, {
    get: (target, name) => {
      if (name === "night") return { colour: "#000000", share: 0 };
      return target[name] ?? "#808080";
    },
  });
  const model = floorModel(4, [], [], undefined, palette);
  for (const { colours } of model.faces) for (const colour of colours) used.add(colour);
  for (const colour of used) assert.match(colour, /^#[0-9a-f]{6}$/);
  assert.ok(model.faces.length > parts.length);
});

const wallsOf = (floor) => features.filter((feature) => feature.floor === floor && feature.type === "wall");
const middle = ({ ring }) => metres(ring.slice(0, 4)).reduce(([x, y], p) => [x + p[0] / 4, y + p[1] / 4], [0, 0]);

test("stands three lifts with their doors to the north on every floor from 1 to 4", () => {
  for (const floor of [0, 5]) assert.deepEqual(liftHallParts(floor), []);
  for (const floor of [1, 2, 3, 4]) {
    const lifts = liftHallParts(floor).filter(({ kind }) => kind.startsWith("lift"));
    const of = (kind) => lifts.filter((part) => part.kind === kind);
    assert.equal(of("liftCabin").length, 3);
    assert.equal(of("liftDoor").length, 6);
    const room = rooms.find((candidate) => candidate.floor === floor && /hissi/i.test(candidate.title));
    for (const cabin of of("liftCabin")) {
      assert.ok(shared(room.geometry, cabin.ring) > area(metres(cabin.ring)) * 0.95);
    }
    const doors = of("liftDoor").map((part) => middle(part));
    const cabins = of("liftCabin").map((part) => middle(part));
    assert.ok(doors.every(([, y], i) => y > cabins[Math.floor(i / 2)][1]));
  }
});

test("climbs from east to west, up on floors 1 to 3 and out of the stairwell on floor 4", () => {
  for (const floor of [1, 2, 3, 4]) {
    const steps = liftHallParts(floor).filter(({ kind }) => kind === "step");
    const climb = [...steps].sort((a, b) => middle(b)[0] - middle(a)[0]);
    assert.deepEqual(climb.map(({ top }) => top), steps.map(({ top }) => top).sort((a, b) => a - b));
    if (floor === 4) assert.ok(climb.at(-1).top < 0 && climb[0].base === -STOREY_M);
    else assert.ok(climb[0].top > 0 && climb[0].base === 0 && climb.at(-1).top < WALL_HEIGHT_M);
    // Every one is a record in the database whose plain drawing it replaces.
    const drawn = features.filter((feature) => feature.floor === floor && isMainStairs(feature.id));
    assert.equal(drawn.length, 1);
    for (const { ring } of steps) assert.ok(shared(drawn[0].geometry, ring) > area(metres(ring)) * 0.95);
  }
});

test("keeps the staircase out of the walls", () => {
  for (const floor of [1, 2, 3, 4]) {
    for (const { kind, ring } of liftHallParts(floor)) {
      if (kind.startsWith("lift")) continue;
      for (const { id, geometry } of wallsOf(floor)) {
        const inWall = shared(geometry, ring);
        assert.ok(inWall < 0.02, `${kind} on floor ${floor} is ${inWall.toFixed(3)} m² into wall ${id}`);
      }
    }
  }
});

test("cuts the stairwell out of the top floor only, all the way through", () => {
  for (const floor of [0, 1, 2, 3]) assert.equal(stairwell(floor), null);
  const palette = new Proxy({ floors: {} }, {
    get: (target, name) => (name === "night" ? { colour: "#000000", share: 0 } : (target[name] ?? "#808080")),
  });
  const { anchor, faces } = floorModel(4, [], [], undefined, palette);
  const well = stairwell(4).slice(0, 4).map((point) => toMetres(anchor, point));
  // A little east of the middle, which is just where two steps meet.
  const [x, y] = [0.2, 0].map((off, axis) => well.reduce((sum, point) => sum + point[axis] / 4, off));
  const covers = ({ corners }) => {
    const turns = corners.map(([ax, ay], i) => {
      const [bx, by] = corners[(i + 1) % corners.length];
      return (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    });
    return turns.every((turn) => turn > 0) || turns.every((turn) => turn < 0);
  };
  const over = faces.filter((face) => face.corners.every(([, , up]) => up === face.corners[0][2])).filter(covers);
  assert.ok(over.length > 0, "a step");
  assert.ok(over.every(({ corners }) => corners[0][2] < 0), "and no floor over it");
});
