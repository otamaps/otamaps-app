/**
 * What the lesson sheet says about one lesson, worked out from plain data:
 * its homework, its next exam and who teaches it. Pure — no React Native, no
 * `@/` imports — as its test build compiles this file on its own.
 */

type Course = {
  /** The group, as a lesson names it: "BI02.08". */
  name: string;
  /** The course alone: "BI02". */
  courseCode: string;
  homework: { date: string; homework: string }[];
  exams: { date: string; name: string | null; caption: string | null; topic: string | null; info: string | null }[];
};

type TimetableExam = { course: string; date: string; name?: string | null; info?: string | null };

export type LessonExam = { day: string; title: string; text: string };

/** `YYYY-MM-DD` from that or from Finnish `D.M.YYYY`; "" when it is neither. */
export function dayOf(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(value.trim());
  return match ? `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}` : "";
}

const key = (code: string) => code.trim().toUpperCase();
/** "MAA05.2" → "MAA05". */
const base = (code: string) => key(code).split(".")[0];

/**
 * The student's course that a lesson is of, by its group code. Failing that by
 * the course's own code, but only when one course has it: with two, either
 * could be the wrong one, and another group's homework is worse than none.
 */
export function courseForLesson<T extends Course>(courses: T[], code: string): T | null {
  if (!code.trim()) return null;
  const exact = courses.find((course) => key(course.name) === key(code));
  if (exact) return exact;
  const same = courses.filter((course) => base(course.courseCode || course.name) === base(code));
  return same.length === 1 ? same[0] : null;
}

/**
 * The homework last set by the lesson's day, all that was set that day. Wilma
 * dates homework by the lesson it was given on and has no due date, so this is
 * what a student has open for a lesson to come.
 */
export function homeworkFor(course: Course, iso: string): { day: string; items: string[] } | null {
  const given = course.homework
    .map((item) => ({ day: dayOf(item.date), text: item.homework.trim() }))
    .filter((item) => item.day && item.day <= iso && item.text);
  if (given.length === 0) return null;
  const day = given.reduce((latest, item) => (item.day > latest ? item.day : latest), "");
  return { day, items: given.filter((item) => item.day === day).map((item) => item.text) };
}

/**
 * The course's next exam from the lesson's day on. The course's own list comes
 * first, as it has the topic; the timetable's exams stand in while that list
 * has not arrived, or when the course could not be told.
 */
export function examFor(
  course: Course | null,
  timetable: TimetableExam[],
  code: string,
  iso: string,
): LessonExam | null {
  const lines = (...parts: (string | null | undefined)[]) => [
    ...new Set(parts.map((part) => part?.trim()).filter((part): part is string => !!part)),
  ];
  const own = (course?.exams ?? []).map((exam) => ({
    day: dayOf(exam.date),
    title: exam.name?.trim() || exam.caption?.trim() || "Koe",
    text: lines(exam.topic, exam.info).join("\n"),
  }));
  // Wilma names an exam's group and its course together: "KE06.07 KE06".
  const listed = timetable
    .filter((exam) => {
      const codes = exam.course.toUpperCase().split(/\s+/);
      return !!code.trim() && (codes.includes(key(code)) || codes.includes(base(code)));
    })
    .map((exam) => ({ day: dayOf(exam.date), title: exam.name?.trim() || "Koe", text: exam.info?.trim() ?? "" }));

  const next = (exams: LessonExam[]) =>
    exams.filter((exam) => exam.day && exam.day >= iso).sort((a, b) => a.day.localeCompare(b.day))[0] ?? null;
  return next(own) ?? next(listed);
}

/** A name's words in one order, without a code in brackets: "Laine Sari (LAI)" and "Sari Laine" alike. */
function nameKey(name: string): string {
  return name
    .replace(/\([^)]*\)/g, " ")
    .toLocaleLowerCase("fi-FI")
    .split(/[\s,]+/)
    .filter(Boolean)
    .sort()
    .join(" ");
}

/** The person a teacher's name stands for, or `null` when none or several do. */
export function personNamed<T extends { name: string }>(people: T[], name: string): T | null {
  const wanted = nameKey(name);
  if (!wanted) return null;
  const found = people.filter((person) => nameKey(person.name) === wanted);
  return found.length === 1 ? found[0] : null;
}
