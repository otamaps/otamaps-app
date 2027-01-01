const assert = require("node:assert/strict");
const test = require("node:test");
const {
  extractCompassInitialMenu,
  lostMenus,
  menuToShow,
  selectOtaniemiSchoolMenu,
} = require("../.expo/canteen-test-build/canteenMenuCore.js");

const payload = {
  weekMenu: {
    menus: [{
      date: "2026-08-13T00:00:00",
      menuPackages: [
        { sortOrder: 38, name: "Tietokylä", meals: [{ name: "Muu ruoka" }] },
        { sortOrder: 72, name: "", meals: [{ name: " Soija-  makaronilaatikkoa ", diets: ["A", "L"] }] },
        { sortOrder: 80, name: "", meals: [{ name: "Jauheliha-makaronilaatikkoa", diets: ["A"] }] },
      ],
    }],
  },
};

test("extracts Compass initial menu JSON from the official page", () => {
  const html = `<script>${"window.__INITIAL_MENU__ = "}${JSON.stringify(payload)};</script>`;
  assert.deepEqual(extractCompassInitialMenu(html), payload);
});

test("keeps only Otaniemen school lunch packages", () => {
  assert.deepEqual(selectOtaniemiSchoolMenu(payload, "2026-08-13"), {
    date: "2026-08-13",
    sections: [
      { title: "Kasvislounas", meals: [{ name: "Soija- makaronilaatikkoa", diets: ["A", "L"] }] },
      { title: "Lounas", meals: [{ name: "Jauheliha-makaronilaatikkoa", diets: ["A"] }] },
    ],
  });
});

test("returns null when the school has no menu for the day", () => {
  assert.equal(selectOtaniemiSchoolMenu(payload, "2026-08-14"), null);
});

test("shows today's food until lunch is over, then the next school day's", () => {
  const days = ["2027-01-08", "2027-01-07", "2027-01-11"].map((date) => ({ date, sections: [] }));
  const shown = (...time) => menuToShow(days, new Date(...time))?.date ?? null;
  assert.equal(shown(2026, 11, 28, 2), "2027-01-07");
  assert.equal(shown(2027, 0, 7, 13, 59), "2027-01-07");
  assert.equal(shown(2027, 0, 7, 14), "2027-01-08");
  assert.equal(shown(2027, 0, 8, 14), "2027-01-11");
  assert.equal(shown(2027, 0, 11, 14), null);
});

test("notices when the food still to come has gone from the source", () => {
  const days = (...dates) => dates.map((date) => ({ date, sections: [] }));
  const saved = days("2027-01-07", "2027-01-08");
  assert.equal(lostMenus(saved, [], "2026-12-28"), true);
  assert.equal(lostMenus(saved, days("2027-01-08"), "2026-12-28"), false);
  // After the last day of a term there is nothing left to lose.
  assert.equal(lostMenus(saved, [], "2027-01-08"), false);
});
