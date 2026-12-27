const assert = require("node:assert/strict");
const test = require("node:test");

const { STRAIGHTENED, withStraightRooms } = require("../.expo/straight-rooms-test-build/straightRoomsCore.js");
const map = require("../lib/mapSnapshot.json");

const straight = withStraightRooms(map);
const PER_LAT = 111_320;
const TURNED = 9.2616;
const metres = (ring) =>
  ring.map(([lng, lat]) => [
    (lng - 24.818738) * PER_LAT * Math.cos((60.18379 * Math.PI) / 180),
    (lat - 60.18379) * PER_LAT,
  ]);
const ringsOf = ({ geometry }) =>
  geometry?.type === "Polygon" ? geometry.coordinates.map(metres) : [];
const area = (ring) =>
  ring.slice(1).reduce((sum, [x, y], i) => sum + ring[i][0] * y - x * ring[i][1], 0) / 2;
/** For each side longer than `least`: how many centimetres it is off over its length. */
const offs = (ring, least) =>
  ring.slice(1).flatMap(([x, y], i) => {
    const [dx, dy] = [x - ring[i][0], y - ring[i][1]];
    const length = Math.hypot(dx, dy);
    if (length < least) return [];
    const angle = (((Math.atan2(dy, dx) * 180) / Math.PI - TURNED + 405) % 90) - 45;
    return [Math.abs(Math.sin((angle * Math.PI) / 180)) * length * 100];
  });
const worst = (item, least = 0.5) => Math.max(0, ...ringsOf(item).flatMap((ring) => offs(ring, least)));

test("the straightened rooms were crooked and are in line with the building", () => {
  for (const { id } of STRAIGHTENED) {
    const [before, after] = [map, straight].map(({ rooms }) => rooms.find((room) => room.id === id));
    assert.ok(worst(before) > 9, before.title);
    // The window wall of 31-käytävä stays, seven centimetres off over 45 metres.
    assert.ok(worst(after) < 8, `${after.title}: ${worst(after)} cm`);
  }
});

test("nothing moves further than the most crooked side was off, and nothing changes its size", () => {
  for (const kind of ["rooms", "features"]) {
    map[kind].forEach((before, i) => {
      const after = straight[kind][i];
      if (after === before) return;
      assert.equal(after.id, before.id);
      const [from, to] = [ringsOf(before), ringsOf(after)];
      from.forEach((ring, r) => {
        ring.forEach(([x, y], p) => {
          const step = Math.hypot(to[r][p][0] - x, to[r][p][1] - y);
          assert.ok(step < 0.35, `${before.id} by ${step}`);
        });
        assert.ok(Math.abs(area(to[r]) / area(ring) - 1) < 0.12, `${before.id} changed size`);
      });
    });
  }
});

test("no neighbour becomes noticeably more crooked", () => {
  // Thirteen centimetres is what many of the rooms are off as they were drawn.
  const ids = new Set(STRAIGHTENED.map(({ id }) => id));
  map.rooms.forEach((before, i) => {
    if (ids.has(before.id) || straight.rooms[i] === before) return;
    const [was, is] = [worst(before), worst(straight.rooms[i])];
    assert.ok(is < Math.max(was + 7, 13), `${before.room_number ?? before.title}: ${was} to ${is} cm`);
  });
  map.features.forEach((before, i) => {
    if (straight.features[i] === before) return;
    const [was, is] = [worst(before, 1), worst(straight.features[i], 1)];
    assert.ok(is < Math.max(was + 7, 13), `wall ${before.id}: ${was} to ${is} cm`);
  });
});

test("rooms that were moved in the editor are left alone", () => {
  const again = withStraightRooms(straight);
  assert.equal(again.rooms, straight.rooms);
  assert.equal(again.features, straight.features);
  assert.equal(withStraightRooms({ rooms: [], features: map.features }).features, map.features);
});
