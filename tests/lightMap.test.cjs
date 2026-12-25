const assert = require("node:assert/strict");
const test = require("node:test");

const {
  DEFAULT_MAP_SETTINGS,
  fewerCorners,
  lightParts,
  lightShapes,
  parseMapSettings,
} = require("../.expo/light-map-test-build/lightMapCore.js");
const { theatreShapes } = require("../.expo/light-map-test-build/theatreCore.js");
const { bikeStands } = require("../.expo/light-map-test-build/bikeStoreCore.js");
const { withAddedRooms } = require("../.expo/light-map-test-build/addedRoomsCore.js");
const { drawnWalls } = require("../.expo/light-map-test-build/roomFrontCore.js");
const { piazzaModels, toMetres } = require("../.expo/light-map-test-build/piazzaCore.js");
const snapshot = require("../lib/mapSnapshot.json");

const rooms = withAddedRooms(snapshot.rooms.filter(({ geometry }) => geometry));
const { features } = snapshot;
const wallsOn = (floor) => features.filter((item) => item.type === "wall" && item.floor === floor);
const area = (ring) => {
  const points = ring.map((point) => toMetres(ring[0], point));
  return Math.abs(
    points.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = points[(i + 1) % points.length];
      return sum + x * nextY - nextX * y;
    }, 0) / 2,
  );
};

const distance = ([x, y], [x0, y0], [x1, y1]) => {
  const [u, v] = [x1 - x0, y1 - y0];
  const share = ((x - x0) * u + (y - y0) * v) / (u * u + v * v || 1);
  const at = Math.min(Math.max(share, 0), 1);
  return Math.hypot(x - x0 - at * u, y - y0 - at * v);
};

test("animations are on and the lighter map is off until you choose otherwise", () => {
  assert.deepEqual(DEFAULT_MAP_SETTINGS, { isAnimated: true, isLight: false });
  for (const raw of [null, "", "{", "null", "[]", "3", '{"isLight":"yes","isAnimated":0}']) {
    assert.deepEqual(parseMapSettings(raw), DEFAULT_MAP_SETTINGS, String(raw));
  }
  assert.deepEqual(parseMapSettings('{"isLight":true}'), { isAnimated: true, isLight: true });
  const saved = { isAnimated: false, isLight: true };
  assert.deepEqual(parseMapSettings(JSON.stringify(saved)), saved);
});

test("the ends of a wall have few corners, and the wall stays where it is", () => {
  const walls = [0, 1, 2, 3, 4].flatMap(wallsOn).map(({ geometry }) => geometry.coordinates[0]);
  assert.ok(walls.length > 100);
  let [before, after] = [0, 0];
  for (const ring of walls) {
    const fewer = fewerCorners(ring);
    before += ring.length;
    after += fewer.length;
    assert.deepEqual([fewer[0], fewer.at(-1)], [ring[0], ring.at(-1)]);
    assert.ok(fewer.every((point) => ring.includes(point)));
    // No corner that went was further than 3 cm from the outline that is left.
    const line = fewer.map((point) => toMetres(ring[0], point));
    for (const point of ring) {
      const at = toMetres(ring[0], point);
      const off = Math.min(...line.slice(1).map((end, i) => distance(at, line[i], end)));
      assert.ok(off < 0.031, `${off} m`);
    }
  }
  assert.ok(after < before / 3, `${after} of ${before}`);
  // One with only its own corners is left alone.
  const box = [[24.8, 60.1], [24.81, 60.1], [24.81, 60.11], [24.8, 60.11], [24.8, 60.1]];
  assert.equal(fewerCorners(box), box);
});

test("no wall goes missing from the lighter map", () => {
  for (const floor of [0, 1, 2, 3, 4]) {
    const [heavy, light] = [false, true].map((isLight) => drawnWalls(floor, rooms, undefined, isLight));
    for (const { geometry } of wallsOn(floor)) {
      const [all, fewer] = [heavy, light].map((wallsOf) => wallsOf(geometry.coordinates));
      assert.deepEqual(fewer.map(({ black }) => black), all.map(({ black }) => black));
    }
  }
});

test("the tables stay in the hall and only the chairs go", () => {
  const { raised } = piazzaModels(rooms, features)[1];
  const kinds = (shapes) => new Set(shapes.map(({ properties }) => properties.kind));
  const [all, light] = [raised, lightShapes(raised)];
  const gone = [...kinds(all)].filter((kind) => !kinds(light).has(kind));
  assert.ok(gone.length > 0 && gone.every((kind) => /^chair|^lockerEdge$/.test(kind)), gone.join());
  const tables = (shapes) => shapes.filter(({ properties }) => properties.kind === "table").length;
  assert.equal(tables(light), tables(all));
  assert.ok(light.length < all.length / 2);
  assert.deepEqual(lightParts([{ kind: "sofa" }, { kind: "bookRed" }]), [{ kind: "sofa" }]);
});

test("a row in Otasali is one seat as wide as all of them", () => {
  const seats = (shapes) => shapes.filter(({ properties }) => /^seat(Red|Orange|Plum)$/.test(properties.kind));
  const all = seats(theatreShapes(1, rooms));
  const light = seats(theatreShapes(1, rooms, undefined, true));
  // A seat and its back for each of 25 places, in 13 rows.
  assert.deepEqual([all.length, light.length], [13 * 25 * 2, 13 * 2]);
  const covered = (shapes) => shapes.reduce((sum, { geometry }) => sum + area(geometry.coordinates[0]), 0);
  // The gaps between the seats are filled as well.
  assert.ok(covered(light) >= covered(all) && covered(light) < covered(all) * 1.15);
  const heights = (shapes) => [...new Set(shapes.map(({ properties }) => properties.height))];
  assert.deepEqual(heights(light), heights(all));
});

test("the bike racks keep their beams, without the bikes", () => {
  const [all, light] = [false, true].map((isLight) => bikeStands(0, rooms, [24.8176, 60.184], isLight));
  assert.ok(light.length > 0 && light.length < all.length / 8);
  assert.ok(light.every(({ kind }) => kind === "bikeStand"));
});
