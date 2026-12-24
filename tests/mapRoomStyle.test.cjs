const assert = require("node:assert/strict");
const test = require("node:test");
const {
  customRoomColour,
  roomCategory,
  roomLabel,
  roomSubtitle,
  wcKind,
} = require("../.expo/map-room-style-test-build/mapRoomStyleCore.js");

test("reads a WC and its side from the title", () => {
  assert.equal(wcKind("WC", null), "wc");
  assert.equal(wcKind("WC | Naiset", null), "women");
  assert.equal(wcKind("WC | Miehet", null), "men");
  assert.equal(wcKind("Varasto", null), null);
});

test("does not mistake a word containing wc for a WC", () => {
  assert.equal(wcKind("Newcastle", null), null);
});

test("keeps a colour chosen by hand and ignores the editor's defaults", () => {
  assert.equal(customRoomColour("#F84F00"), "#f84f00");
  assert.equal(customRoomColour("#EFF2F7"), null);
  assert.equal(customRoomColour("#E7F0FF"), null);
  assert.equal(customRoomColour("#F7FAFE"), null);
  assert.equal(customRoomColour("not a colour"), null);
  assert.equal(customRoomColour(null), null);
});

test("sorts the school's real rooms into categories", () => {
  assert.equal(roomCategory("Biologia", "2239", "#EFF2F7"), "classroom");
  assert.equal(roomCategory("Opetustila", "3128", "#EFF2F7"), "classroom");
  assert.equal(roomCategory("WC | Naiset", null, "#E7F0FF"), "wc");
  assert.equal(roomCategory("Hissit", "2. kerros", "#EFF2F7"), "lift");
  assert.equal(roomCategory("Ruokalinjasto", null, "#F7FAFE"), "food");
  assert.equal(roomCategory("Koulun kirjasto", "Kirjasto", "#EFF2F7"), "library");
  assert.equal(roomCategory("Kirjastoluokka", "1118", "#EFF2F7"), "library");
  assert.equal(roomCategory("OPO", "2402", "#EFF2F7"), "office");
  assert.equal(roomCategory("Terveydenhoitaja", null, "#EFF2F7"), "office");
  assert.equal(roomCategory("Liikuntasali", "LI1", "#EFF2F7"), "sport");
  assert.equal(roomCategory("Kemia varasto", null, "#EFF2F7"), "storage");
  assert.equal(roomCategory("Piazza", "Piazza ", "#F7FAFE"), "open");
  assert.equal(roomCategory("Temekäytävä", null, "#F7FAFE"), "open");
  assert.equal(roomCategory("Helmet", "Helmet", "#F84F00"), "custom");
});

test("treats any room the editor filled as open area as open", () => {
  assert.equal(roomCategory("Datanurkka", "Datanurkka", "#F7FAFE"), "open");
  assert.equal(roomCategory("Jotain uutta", null, "#F7FAFE"), "open");
});

test("labels a room by its number, or its name when it has none", () => {
  assert.equal(roomLabel("Biologia", "2239", "classroom"), "2239");
  assert.equal(roomLabel("Kanslia", null, "office"), "Kanslia");
  assert.equal(roomLabel("WC | Naiset", null, "wc"), "WC");
  assert.equal(roomLabel("Hissit", "1. kerros", "lift"), "Hissi");
  assert.equal(roomLabel("  ", null, "classroom"), "");
});

test("adds the name under a number only when it says something", () => {
  assert.equal(roomSubtitle("Biologia", "2239"), "Biologia");
  assert.equal(roomSubtitle("Opetustila", "3128"), "");
  assert.equal(roomSubtitle("Kanslia", null), "");
  assert.equal(roomSubtitle("Piazza", "Piazza "), "");
  assert.equal(roomSubtitle("WC | Naiset", null), "Naiset");
  assert.equal(roomSubtitle("WC | Miehet", null), "Miehet");
  assert.equal(roomSubtitle("WC", null), "");
});
