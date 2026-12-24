import { pickLesson, type LessonPick, type SheetLesson } from "@/lib/mapSheetCore";
import { getSession } from "@/lib/wilma/graphqlClient";
import { formatLocalISO, getMondayOfWeek } from "@/lib/wilma/scheduleDates";
import { fetchSchoolWeek } from "@/lib/wilma/wilmaHome";
import { useWhileVisible } from "@/lib/useWhileVisible";
import { useCallback, useState } from "react";

/** How often today's lessons are asked for again; the client caches them anyway. */
const RELOAD_MS = 10 * 60_000;
/** How often the countdown is worked out again. */
const TICK_MS = 30_000;

async function loadTodaysLessons(): Promise<SheetLesson[]> {
  // Signed out of Wilma, the map simply has no lesson to point at.
  if (!(await getSession().catch(() => null))) return [];
  const today = new Date();
  const week = await fetchSchoolWeek(getMondayOfWeek(0, today));
  const day = week.days.find((entry) => entry.iso === formatLocalISO(today));
  return (day?.agenda ?? []).map((lesson) => ({
    start: lesson.start,
    end: lesson.end,
    title: lesson.title,
    code: lesson.code,
    room: lesson.room,
  }));
}

/**
 * Today's next lesson for the map: its card in the sheet, its pin on the map
 * and the first row of search. Best effort — offline or signed out it is
 * `null` and those places leave it out, as the Wilma tab is where a failed
 * timetable is reported.
 */
export function useNextLesson(): LessonPick | null {
  const [lessons, setLessons] = useState<SheetLesson[]>([]);
  const [now, setNow] = useState(() => new Date());

  useWhileVisible(
    useCallback(() => {
      let cancelled = false;
      const reload = () => {
        loadTodaysLessons()
          .then((loaded) => {
            if (!cancelled) setLessons(loaded);
          })
          .catch(() => undefined);
      };
      // Back from the background, the countdown and the day may both be stale.
      setNow(new Date());
      reload();
      const reloadTimer = setInterval(reload, RELOAD_MS);
      const tickTimer = setInterval(() => setNow(new Date()), TICK_MS);
      return () => {
        cancelled = true;
        clearInterval(reloadTimer);
        clearInterval(tickTimer);
      };
    }, []),
  );

  return pickLesson(lessons, now.toTimeString().slice(0, 5));
}
