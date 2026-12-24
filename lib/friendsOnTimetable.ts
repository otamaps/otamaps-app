import { type Friend, getFriends } from "@/lib/friendsHandler";
import type { LunchShiftRow } from "@/lib/lunchShiftCore";
import { isTransientNetworkError } from "@/lib/networkErrors";
import { reportHandledError } from "@/lib/sentry";
import { fetchFriendsWeekLessons, type SharedScheduleLesson } from "@/lib/sharedSchedule";
import { type FriendDay, friendDay } from "@/lib/todayCardCore";
import { mondayOf } from "@/lib/wilma/dayAgendaCore";
import { formatLocalISO, isoWeekdayOf, parseLocalISO } from "@/lib/wilma/scheduleDates";
import { cachedLunchShifts } from "@/lib/wilma/wilmaHome";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";

/**
 * How long the friends' lessons are kept on screen before a return to the tab
 * asks again. Short, so a friend who stops sharing is gone within minutes.
 */
const FRESH_MS = 5 * 60_000;
const NO_FRIENDS: FriendDay[] = [];

export type FriendsOnTimetable = {
  /** `null` until known, when nothing may be said about having none. */
  hasFriends: boolean | null;
  /** The friends with lessons shared for a day. A new function once it answers differently. */
  friendsOn: (iso: string) => FriendDay[];
  refresh: () => void;
};

/**
 * Accepted friends' shared lessons for the days on screen. Only what each one
 * shares for that very week, which the database enforces. Best effort: when
 * it cannot be loaded, the timetable is simply shown without them.
 */
export function useFriendsOnTimetable(isos: string[]): FriendsOnTimetable {
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [shifts, setShifts] = useState<LunchShiftRow[]>([]);
  const [weeks, setWeeks] = useState<Record<string, Map<string, SharedScheduleLesson[]>>>({});
  // Moved on to ask for everything again.
  const [round, setRound] = useState(0);
  const askedAt = useRef(0);
  const asked = useRef(new Set<string>());

  const refresh = useCallback(() => {
    askedAt.current = Date.now();
    setRound((current) => current + 1);
  }, []);
  useFocusEffect(
    useCallback(() => {
      const refreshIfOld = () => {
        if (Date.now() - askedAt.current > FRESH_MS) refresh();
      };
      refreshIfOld();
      // A tab left open stays focused, so coming back to the app counts too.
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") refreshIfOld();
      });
      return () => subscription.remove();
    }, [refresh]),
  );

  useEffect(() => {
    if (round === 0) return;
    let cancelled = false;
    // The saved list first, then the server's: a slow connection should not
    // leave the timetable without faces it already knows.
    const load = async () => {
      const saved = await getFriends();
      if (!cancelled) setFriends((current) => current ?? saved);
      const fresh = await getFriends(true);
      if (!cancelled) setFriends(fresh);
    };
    load().catch((error) => {
      if (isTransientNetworkError(error)) return;
      reportHandledError(error, { area: "friends", operation: "load_for_timetable", level: "warning" });
    });
    cachedLunchShifts()
      .then((rows) => {
        if (!cancelled) setShifts(rows);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [round]);

  const idKey = friends ? friends.map((friend) => friend.id).sort().join(",") : "";
  const mondayKey = [...new Set(isos.map(mondayOf))].sort().join(",");
  useEffect(() => {
    if (!idKey) return;
    for (const monday of mondayKey.split(",").filter(Boolean)) {
      const key = `${round}:${monday}:${idKey}`;
      if (asked.current.has(key)) continue;
      asked.current.add(key);
      fetchFriendsWeekLessons(idKey.split(","), monday)
        .then((lessons) => setWeeks((current) => ({ ...current, [monday]: lessons })))
        .catch((error) => {
          // Asked for again on the next round, or when the days change.
          asked.current.delete(key);
          if (isTransientNetworkError(error)) return;
          reportHandledError(error, {
            area: "shared_schedule",
            operation: "load_friends_week",
            level: "warning",
          });
        });
    }
  }, [idKey, mondayKey, round]);

  const isoKey = isos.join(",");
  const byDay = useMemo(() => {
    const days = new Map<string, FriendDay[]>();
    if (!friends?.length) return days;
    const thisMonday = mondayOf(formatLocalISO(new Date()));
    for (const iso of isoKey.split(",").filter(Boolean)) {
      const date = parseLocalISO(iso);
      if (!date) continue;
      const monday = mondayOf(iso);
      const week = weeks[monday];
      const shiftRows = shifts.filter((row) => row.weekday === isoWeekdayOf(date));
      const found = friends.flatMap((friend) => {
        // Until the week has arrived, or offline, this week's lessons as
        // saved with the friends list. Never once it has: someone missing
        // from it has stopped sharing.
        const lessons = week
          ? (week.get(friend.id) ?? [])
          : monday === thisMonday
            ? (friend.lessons ?? [])
            : [];
        return friendDay(friend, lessons, iso, shiftRows) ?? [];
      });
      if (found.length) days.set(iso, found);
    }
    return days;
  }, [friends, isoKey, shifts, weeks]);

  const friendsOn = useCallback((iso: string) => byDay.get(iso) ?? NO_FRIENDS, [byDay]);
  return {
    hasFriends: friends ? friends.length > 0 : null,
    friendsOn,
    refresh,
  };
}
