const assert = require("node:assert/strict");
const test = require("node:test");
const {
  baseMapLayer,
  customRoomColour,
  lighterColour,
  mixedColour,
  isBlackRoom,
  isHelmet,
  roomCategory,
  roomLabel,
  roomSubtitle,
  wcKind,
} = require("../.expo/map-room-style-test-build/mapRoomStyleCore.js");

test("reads a WC and its side from the title", () => {
  assert.equal(wcKind("WC", null), "wc");
  assert.equal(wcKind("WC | Naiset", null), "women");
  assert.equal(wcKind("WC | Miehet", null), "men");
  assert.equal(wcKind("WC | Esteetön", null), "accessible");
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
  assert.equal(roomCategory("Otasali", "1508", "#EFF2F7"), "theatre");
  assert.equal(roomCategory("Temevarasto", null, "#EFF2F7"), "storage");
});

test("mixes a colour with white", () => {
  assert.equal(lighterColour("#f84f00", 0), "#f84f00");
  assert.equal(lighterColour("#f84f00", 0.25), "#fa7b40");
  assert.equal(lighterColour("#f84f00", 1), "#ffffff");
});

test("mixes one colour into another", () => {
  assert.equal(mixedColour("#000000", "#FFFFFF", 0.5), "#808080");
  assert.equal(mixedColour("#102030", "#FFFFFF", 0), "#102030");
  assert.equal(mixedColour("#102030", "#a0b0c0", 1), "#a0b0c0");
  assert.equal(mixedColour("#102030", "#a0b0c0", 1.4), "#a0b0c0");
});

test("hides shops and recolours buildings on the basemap in both modes", () => {
  const night = { ground: "#111111", greenery: "#112211", path: "#222222" };
  for (const basemap of [null, night]) {
    const colours = { buildings: "#eeeeee", basemap };
    const shop = { id: "Shop", type: "symbol", "source-layer": "poi", layout: { "icon-size": 1 } };
    assert.deepEqual(baseMapLayer(shop, colours).layout, { "icon-size": 1, visibility: "none" });
    const building = { id: "Building", type: "fill", "source-layer": "building" };
    assert.deepEqual(baseMapLayer(building, colours).paint, {
      "fill-color": "#eeeeee",
      "fill-opacity": 1,
    });
  }
});

test("recolours the land only when it is given colours for it", () => {
  const land = { id: "Background", type: "background", paint: { "background-color": "#abcdef" } };
  const wood = { id: "Wood", type: "fill", "source-layer": "landcover", paint: {} };
  const path = { id: "Path", type: "line", paint: { "line-width": 2 } };
  const water = { id: "Water", type: "fill", paint: { "fill-color": "#0000ff" } };
  const basemap = { ground: "#111111", greenery: "#112211", path: "#222222" };
  const night = { buildings: "#333333", basemap };
  const day = { buildings: "#eeeeee", basemap: null };
  for (const layer of [land, wood, path, water]) assert.equal(baseMapLayer(layer, day), layer);
  assert.equal(baseMapLayer(land, night).paint["background-color"], "#111111");
  assert.equal(baseMapLayer(wood, night).paint["fill-color"], "#112211");
  assert.deepEqual(baseMapLayer(path, night).paint, { "line-width": 2, "line-color": "#222222" });
  assert.equal(baseMapLayer(water, night), water);
});

test("treats any room the editor filled as open area as open", () => {
  assert.equal(roomCategory("Datanurkka", "Datanurkka", "#F7FAFE"), "open");
  assert.equal(roomCategory("Jotain uutta", null, "#F7FAFE"), "open");
});

test("labels a room by its number, or its name when it has none", () => {
  assert.equal(roomLabel("Biologia", "2239", "classroom"), "2239");
  assert.equal(roomLabel("Kanslia", null, "office"), "Kanslia");
  assert.equal(roomLabel("Harrin koppi", "2", "classroom"), "Harrin koppi");
  assert.equal(roomLabel("WC | Naiset", null, "wc"), "WC");
  assert.equal(roomLabel("Hissit", "1. kerros", "lift"), "Hissi");
  assert.equal(roomLabel("  ", null, "classroom"), "");
});

test("adds the name under a number only when it says something", () => {
  assert.equal(roomSubtitle("Biologia", "2239"), "Biologia");
  assert.equal(roomSubtitle("Opetustila", "3128"), "");
  assert.equal(roomSubtitle("Kanslia", null), "");
  assert.equal(roomSubtitle("Harrin koppi", "2"), "", "it is the label");
  assert.equal(roomSubtitle("Piazza", "Piazza "), "");
  assert.equal(roomSubtitle("WC | Naiset", null), "Naiset");
  assert.equal(roomSubtitle("WC | Miehet", null), "Miehet");
  assert.equal(roomSubtitle("WC | Esteetön", null), "Esteetön");
  assert.equal(roomSubtitle("WC", null), "");
});

test("paints Otasali and the rooms behind its stage black, and no other music room", () => {
  assert.ok(isBlackRoom("Otasali", "1508"));
  assert.ok(isBlackRoom("Temevarasto", null));
  assert.ok(isBlackRoom("Musiikki", "1504"));
  assert.ok(!isBlackRoom("Musiikki", "1518"));
  assert.ok(!isBlackRoom("Studio", "1534"), "only its walls are");
  assert.ok(isHelmet(" Helmet ") && !isHelmet("Kirjastoluokka"));
  assert.ok(!isBlackRoom(null, null));
});
