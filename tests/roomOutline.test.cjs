const assert = require("node:assert/strict");
const test = require("node:test");

const { NO_OUTLINES, outlineSlots } = require("../.expo/room-outline-test-build/roomOutlineCore.js");

const room = (id, up = 0) => ({ id, geometry: `outline of ${id}`, up });

test("keeps a closed room's outline while it fades out", () => {
  const open = outlineSlots(NO_OUTLINES, 2, room("a"));
  assert.equal(open.rooms[open.lit].id, "a");
  const closed = outlineSlots(open, 2, null);
  assert.equal(closed.lit, null);
  assert.deepEqual(closed.rooms, open.rooms);
});

test("fades from one room to another in two slots, and back again in the same ones", () => {
  const a = outlineSlots(NO_OUTLINES, 2, room("a"));
  const b = outlineSlots(a, 2, room("b"));
  assert.notEqual(b.lit, a.lit);
  assert.deepEqual(b.rooms.map((each) => each.id).sort(), ["a", "b"]);
  const again = outlineSlots(b, 2, room("a"));
  assert.equal(again.lit, a.lit);
  // A third one takes the place of the one that has faded the longest.
  const c = outlineSlots(b, 2, room("c"));
  assert.equal(c.lit, a.lit);
  assert.equal(c.rooms[b.lit].id, "b");
  const afterClosing = outlineSlots(outlineSlots(b, 2, null), 2, room("c"));
  assert.equal(afterClosing.rooms[b.lit].id, "b");
});

test("clears both at once when the floor changes", () => {
  const b = outlineSlots(outlineSlots(NO_OUTLINES, 1, room("a")), 1, room("b"));
  const moving = outlineSlots(b, null, null);
  assert.deepEqual([moving.rooms, moving.lit], [[null, null], null]);
  const there = outlineSlots(moving, 3, room("d"));
  assert.equal(there.rooms.filter(Boolean).length, 1);
});

test("gives back the same object when nothing changes, and takes a changed outline in place", () => {
  assert.equal(outlineSlots(NO_OUTLINES, null, null), NO_OUTLINES);
  const a = outlineSlots(NO_OUTLINES, 1, room("a"));
  assert.equal(outlineSlots(a, 1, room("a")), a);
  const raised = outlineSlots(a, 1, room("a", 2));
  assert.equal(raised.lit, a.lit);
  assert.equal(raised.rooms[a.lit].up, 2);
});
