const assert = require("node:assert/strict");
const test = require("node:test");
const { mainDishes, planLunchNudges, shortDish } = require("../.expo/lunch-nudge-test-build/lunchNudgeCore.js");

const day = (date, lunch, vegetarian) => ({
  date,
  sections: [
    ...(vegetarian ? [{ title: "Otaniemen lukion kasvislounas klo.10.45-12.35", meals: [{ name: vegetarian, diets: [] }] }] : []),
    ...(lunch ? [{ title: "Otaniemen lukion lounas klo:10.45-12.35", meals: [{ name: lunch, diets: [] }, { name: "Ohraa", diets: [] }] }] : []),
  ],
});
const at = (...parts) => new Date(...parts).getTime();
const times = (nudges) => nudges.map((nudge) => nudge.at);

// School starts on Thursday 7 January 2027, after the holiday.
const DAYS = [
  day("2027-01-07", "Broilerikastiketta", "Kasviskastiketta"),
  day("2027-01-08", "Pyöryköitä", "Porkkananappeja"),
  day("2027-01-11", "Butter Chicken", "Butter Mifu"),
  day("2027-01-12", null, "Sosekeittoa"),
  day("2027-01-18", "Kalkkunacurrya", "Mifucurrya"),
];

test("the ordinary and the vegetarian main dish are told apart", () => {
  assert.deepEqual(mainDishes(DAYS[0]), { lunch: "Broilerikastiketta", vegetarian: "Kasviskastiketta" });
  assert.deepEqual(mainDishes(DAYS[3]), { lunch: null, vegetarian: "Sosekeittoa" });
});

test("once a week comes on the Sunday before, with the week's food", () => {
  const nudges = planLunchNudges(DAYS, "weekly", at(2026, 11, 28, 12));
  assert.deepEqual(times(nudges), [at(2027, 0, 3, 17, 34), at(2027, 0, 10, 17, 34), at(2027, 0, 17, 17, 34)]);
  assert.equal(nudges[0].body, "Broilerikastiketta, pyöryköitä");
  assert.equal(nudges[1].body, "Butter Chicken, sosekeittoa");
  assert.equal(nudges[0].date, "2027-01-07");
});

test("a full week shows two dishes and says there is more", () => {
  const week = ["Lasagnettea", "Butter Chicken ja kasviksia", "Keittoa"].map((dish, i) => day(`2027-01-1${i + 1}`, dish));
  assert.equal(planLunchNudges(week, "weekly", 0)[0].body, "Lasagnettea, Butter Chicken… Katso loput");
});

test("a dish loses the caterer's decorations", () => {
  assert.equal(shortDish("Marry me - juustoista broilerikastiketta"), "juustoista broilerikastiketta");
  assert.equal(shortDish("Tulista jauhelihapataa - Chili con carnea"), "Tulista jauhelihapataa");
  assert.equal(shortDish("Kala-kasvispyöryköitä"), "Kala-kasvispyöryköitä");
});

test("every school day comes the evening before, Monday's on Sunday", () => {
  const nudges = planLunchNudges(DAYS, "daily", at(2027, 0, 7, 17, 34));
  assert.deepEqual(times(nudges), [at(2027, 0, 10, 17, 34), at(2027, 0, 11, 17, 34), at(2027, 0, 17, 17, 34)]);
  assert.equal(nudges[0].body, "Butter Chicken tai Butter Mifu");
});

test("before the question, a week without opening the app is needed", () => {
  // Opened on Monday: this Sunday is too soon.
  assert.deepEqual(times(planLunchNudges(DAYS, null, at(2026, 11, 28, 12))), [at(2027, 0, 10, 17, 34), at(2027, 0, 17, 17, 34)]);
  // Opened exactly a week before.
  assert.deepEqual(times(planLunchNudges(DAYS, null, at(2027, 0, 3, 17, 34))), [at(2027, 0, 10, 17, 34), at(2027, 0, 17, 17, 34)]);
  assert.deepEqual(times(planLunchNudges(DAYS, null, at(2027, 0, 3, 17, 35))), [at(2027, 0, 17, 17, 34)]);
});

test("before the question there are at most two", () => {
  const more = [...DAYS, day("2027-01-25", "Lasagnettea"), day("2027-02-01", "Keittoa")];
  assert.equal(planLunchNudges(more, null, at(2026, 11, 20, 12)).length, 2);
});

test("no menu, or a no, means no notifications", () => {
  assert.deepEqual(planLunchNudges([], "daily", 0), []);
  assert.deepEqual(planLunchNudges(DAYS, "off", 0), []);
  assert.deepEqual(planLunchNudges([day("2027-01-20")], "weekly", 0), []);
});

test("someone vegetarian or vegan hears only of food for them", () => {
  const days = [
    { date: "2027-01-11", sections: [{ title: "Kasvislounas", meals: [{ name: "Butter Mifua", diets: ["L"] }] }, { title: "Lounas", meals: [{ name: "Butter Chicken", diets: ["L"] }] }] },
    { date: "2027-01-12", sections: [{ title: "Kasvislounas", meals: [{ name: "Kasvispuikkoja", diets: ["Veg"] }] }, { title: "Lounas", meals: [{ name: "Pyöryköitä", diets: [] }] }] },
  ];
  const bodies = (choice, diet) => planLunchNudges(days, choice, 0, diet).map(({ body }) => body);
  const none = "Ruokalistalla ei ole vegaanista pääruokaa";
  assert.deepEqual(bodies("daily", "vegetarian"), ["Butter Mifua", "Kasvispuikkoja"]);
  assert.deepEqual(bodies("daily", "vegan"), [none, "Kasvispuikkoja"]);
  assert.deepEqual(bodies("weekly", "vegetarian"), ["Butter Mifua, kasvispuikkoja"]);
  assert.deepEqual(bodies("weekly", "vegan"), ["Kasvispuikkoja"]);
  assert.deepEqual(planLunchNudges(days.slice(0, 1), "weekly", 0, "vegan")[0].body, none);
  // A holiday is not a day without vegan food.
  assert.deepEqual(planLunchNudges([day("2027-01-20")], "daily", 0, "vegan"), []);
  assert.deepEqual(planLunchNudges([day("2027-01-20", "Kalaa")], "daily", 0, "vegetarian"), []);
});

test("a vegan is told when a side is not vegan, and names do not decide", () => {
  const menu = (...meals) => [{ date: "2027-01-08", sections: [{ title: "Kasvislounas", meals: meals.map(([name, ...diets]) => ({ name, diets })) }] }];
  const body = (days, diet = "vegan") => planLunchNudges(days, "daily", 0, diet)[0].body;
  const nuggets = menu(["Porkkananappeja", "M", "Veg"], ["Perunamuusia", "L"]);
  assert.equal(body(nuggets), "Porkkananappeja. Kaikki lisukkeet eivät ole vegaanisia.");
  assert.equal(body(nuggets, "vegetarian"), "Porkkananappeja");
  assert.equal(body(menu(["Kasviskastiketta", "L", "G"], ["Riisiä", "Veg"])), "Ruokalistalla ei ole vegaanista pääruokaa");
});
