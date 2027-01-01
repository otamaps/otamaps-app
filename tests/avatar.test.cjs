const assert = require("node:assert/strict");
const test = require("node:test");
const { randomUUID } = require("node:crypto");
const { GLYPHS, glyphFor, initialOf, ownFaceFor } = require("../.expo/avatar-test-build/avatarCore.js");

test("a person keeps their shape", () => {
  // Pinned, as changing it would give every student another one.
  assert.equal(GLYPHS.indexOf(glyphFor("00000000-0000-4000-8000-000000000001")), 4);
});

test("every shape is handed out about as often", () => {
  const counts = GLYPHS.map(() => 0);
  for (let index = 0; index < 14000; index += 1) counts[GLYPHS.indexOf(glyphFor(randomUUID()))] += 1;
  assert.ok(Math.min(...counts) > 800 && Math.max(...counts) < 1200, counts.join());
});

test("nobody gets someone's own face by chance", () => {
  for (let index = 0; index < 5000; index += 1) assert.equal(ownFaceFor(randomUUID()), null);
});

test("the letter comes from the name", () => {
  assert.equal(initialOf(" äiti"), "Ä");
  assert.equal(initialOf(""), "?");
  assert.equal(initialOf(null), "?");
});
