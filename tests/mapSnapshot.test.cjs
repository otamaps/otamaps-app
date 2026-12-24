const assert = require("node:assert/strict");
const test = require("node:test");
const { assertComplete, buildSnapshot, format } = require("../scripts/update-map-snapshot.js");
const shipped = require("../lib/mapSnapshot.json");

const shape = { type: "Polygon", coordinates: [[[24.818060115048628, 60.183844517769565]]] };

test("keeps what the map needs, without other columns or the traced image", () => {
  const { rooms, features } = buildSnapshot({
    rooms: [{ id: "b", title: "Kemia", description: "Vain opettajille", created_at: "2025-06-29", geometry: shape, floor: 2 }],
    features: [
      { id: "a", type: "wall", floor: 1, geometry: shape },
      { id: "c", type: "floor-plan", floor: 1, geometry: shape },
    ],
  });
  assert.equal(rooms[0].description, "Vain opettajille");
  assert.equal("created_at" in rooms[0], false);
  assert.deepEqual(rooms[0].geometry.coordinates, [[[24.81806012, 60.18384452]]]);
  assert.deepEqual(features.map((feature) => feature.id), ["a"]);
});

test("leaves a shape stored as text alone", () => {
  const text = JSON.stringify(shape);
  const { features } = buildSnapshot({ rooms: [], features: [{ id: "a", type: "furniture", geometry: text }] });
  assert.equal(features[0].geometry, text);
});

test("refuses an empty or half-empty download", () => {
  const rows = (count) => Array.from({ length: count }, () => ({}));
  assert.throws(() => assertComplete({ rooms: [], features: rows(9) }, null));
  assert.throws(() => assertComplete({ rooms: rows(4), features: rows(9) }, { rooms: rows(9), features: rows(9) }));
  assertComplete({ rooms: rows(8), features: rows(9) }, { rooms: rows(9), features: rows(9) });
});

test("the file in the app is whole and as the script writes it", () => {
  assert.deepEqual(JSON.parse(format(buildSnapshot(shipped))), shipped);
  assert.ok(shipped.rooms.length > 100);
  assert.ok(shipped.features.length > 400);
  assert.ok(shipped.rooms.every((room) => room.id && room.geometry && Number.isInteger(room.floor)));
  assert.deepEqual([...new Set(shipped.rooms.map((room) => room.floor))].sort(), [0, 1, 2, 3, 4]);
});
