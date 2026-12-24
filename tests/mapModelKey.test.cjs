const assert = require("node:assert/strict");
const test = require("node:test");
const {
  dataHash,
  parseSavedModels,
  withSavedModel,
} = require("../.expo/map-model-key-test-build/mapModelKeyCore.js");

const model = (from) => ({ from, id: `floor-2-${from}`, anchor: [24.8, 60.18] });

test("tells one map from another by a single corner", () => {
  const { rooms } = require("../lib/mapSnapshot.json");
  const before = dataHash(rooms);
  assert.equal(dataHash(rooms), before);

  const moved = structuredClone(rooms);
  const room = moved.find(({ geometry }) => geometry?.type === "Polygon");
  room.geometry.coordinates[0][0][0] += 1e-7;
  assert.notEqual(dataHash(moved), before);
});

test("gives data that is nearly the same different names", () => {
  const names = new Set();
  for (let i = 0; i < 20_000; i++) names.add(dataHash([`floor ${i}`, 24.8]));
  for (let i = 0; i < 20_000; i++) names.add(dataHash(["floor", 24.8 + i * 1e-9]));
  assert.equal(names.size, 40_000);
});

test("tells apart data of the same content in another form", () => {
  const forms = [1, "1", [1], [[1]], { a: 1 }, { b: 1 }, { a: "1" }, [1, []], [[1], []], null, true, false, [], {}, "", 0];
  assert.equal(new Set(forms.map(dataHash)).size, forms.length);
});

test("reads saved models, but not a damaged list", () => {
  assert.deepEqual(parseSavedModels(JSON.stringify([model("a")])), [model("a")]);
  assert.deepEqual(parseSavedModels(null), []);
  assert.deepEqual(parseSavedModels("[{"), []);
  assert.deepEqual(parseSavedModels("{}"), []);
  assert.deepEqual(parseSavedModels('[null, {"from":"a","id":"b","anchor":[null,1]}]'), []);
});

test("keeps the light and the dark one, the newest first", () => {
  let saved = withSavedModel([], model("light"));
  saved = withSavedModel(saved, model("dark"));
  assert.deepEqual(saved.map(({ from }) => from), ["dark", "light"]);
  saved = withSavedModel(saved, model("light"));
  assert.deepEqual(saved.map(({ from }) => from), ["light", "dark"]);
  saved = withSavedModel(saved, model("newer"));
  assert.deepEqual(saved.map(({ from }) => from), ["newer", "light"]);
});
