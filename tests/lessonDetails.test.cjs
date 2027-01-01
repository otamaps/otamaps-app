const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  courseForLesson,
  dayOf,
  examFor,
  homeworkFor,
  personNamed,
} = require("../.expo/lesson-details-test-build/lessonDetailsCore.js");

const course = (name, more = {}) => ({ name, courseCode: name.split(".")[0], homework: [], exams: [], ...more });
const exam = (date, more = {}) => ({ date, name: null, caption: null, topic: null, info: null, ...more });

test("reads both of Wilma's date forms", () => {
  assert.equal(dayOf("2027-01-07"), "2027-01-07");
  assert.equal(dayOf("7.1.2027"), "2027-01-07");
  assert.equal(dayOf(""), "");
});

test("finds the course by its group", () => {
  const courses = [course("KE04.01"), course("KE04.02")];
  assert.equal(courseForLesson(courses, " ke04.02 ").name, "KE04.02");
});

test("falls back to the course code only when one course has it", () => {
  assert.equal(courseForLesson([course("KE04.01"), course("BI02.1")], "KE04.09").name, "KE04.01");
  assert.equal(courseForLesson([course("KE04.01"), course("KE04.02")], "KE04.09"), null);
  assert.equal(courseForLesson([course("KE04.01")], "KE05.01"), null);
  assert.equal(courseForLesson([course("KE04.01")], ""), null);
});

test("shows the homework last set by the lesson's day", () => {
  const ke = course("KE04.01", {
    homework: [
      { date: "2026-12-15", homework: "Vanha" },
      { date: "2026-12-17", homework: "Luvut 3–5" },
      { date: "17.12.2026", homework: "Moniste" },
      { date: "2027-01-11", homework: "Myöhempi" },
      { date: "2026-12-18", homework: "  " },
    ],
  });
  assert.deepEqual(homeworkFor(ke, "2027-01-07"), { day: "2026-12-17", items: ["Luvut 3–5", "Moniste"] });
  assert.equal(homeworkFor(ke, "2026-12-01"), null);
});

test("shows the next exam from the lesson's day on, with its topic", () => {
  const ke = course("KE04.01", {
    exams: [exam("2027-02-01"), exam("2027-01-12", { topic: "Luvut 1–6", info: "Luvut 1–6" }), exam("2026-12-01")],
  });
  assert.deepEqual(examFor(ke, [], "KE04.01", "2027-01-12"), { day: "2027-01-12", title: "Koe", text: "Luvut 1–6" });
  assert.equal(examFor(ke, [], "KE04.01", "2027-03-01"), null);
});

test("takes the timetable's exam when the course's list has none", () => {
  const listed = [
    { course: "KE04.01 KE04", date: "12.1.2027", info: "Laskin mukaan" },
    { course: "BI02.01 BI02", date: "8.1.2027" },
  ];
  assert.deepEqual(examFor(null, listed, "KE04.01", "2027-01-07"), {
    day: "2027-01-12",
    title: "Koe",
    text: "Laskin mukaan",
  });
  assert.equal(examFor(null, listed, "", "2027-01-07"), null);
});

test("matches a teacher whichever way round the name is", () => {
  const people = [{ name: "Laine Sari" }, { name: "Niemi Tuomas" }, { name: "Niemi Tuomas" }];
  assert.equal(personNamed(people, "Sari Laine (LAI)"), people[0]);
  assert.equal(personNamed(people, "Niemi Tuomas"), null);
  assert.equal(personNamed(people, "Laine"), null);
  assert.equal(personNamed(people, ""), null);
});
