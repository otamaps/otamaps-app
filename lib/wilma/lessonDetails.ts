import {
  fetchCoursework,
  fetchMessageRecipients,
  fetchWilmaQueryCapabilities,
  type WilmaCourse,
  type WilmaMessageRecipient,
} from "@/lib/wilma/graphqlClient";

/**
 * Everything the lesson sheet needs beyond the timetable. The lesson itself is
 * on screen at once, so each part arrives by itself and one that fails costs
 * only its own lines. The same requests as the coursework and teachers pages
 * make, so they share those pages' caches.
 */
export function fetchLessonCourses(): Promise<WilmaCourse[]> {
  return fetchCoursework();
}

export type LessonPeople = {
  people: WilmaMessageRecipient[];
  /** Whether the server can show a teacher's timetable. */
  schedules: boolean;
};

export async function fetchLessonPeople(): Promise<LessonPeople> {
  const [people, capabilities] = await Promise.all([
    fetchMessageRecipients().catch((): WilmaMessageRecipient[] => []),
    fetchWilmaQueryCapabilities().catch(() => new Set<string>()),
  ]);
  return { people, schedules: capabilities.has("teacherSchedule") };
}
