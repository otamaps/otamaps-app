import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMemo, useSyncExternalStore } from "react";

import type { Friend } from "@/lib/friendsHandler";
import { formatLocalISO } from "@/lib/wilma/scheduleDates";

/**
 * Invented friends for looking at the map with people on it. They are made up
 * on the phone, only in a development build, and added on the map screen
 * alone: put into `getFriends` they would be saved with the real list, and
 * would count as a reason to ask for background location.
 */
const STORAGE_KEY = "debugFriends";
const ID_PREFIX = "00000000-0000-4000-8000-0000000000";

/** On until turned off in Kartta settings. */
let isOn = __DEV__;
const listeners = new Set<() => void>();

function publish(next: boolean) {
  isOn = next;
  listeners.forEach((listener) => listener());
}

if (__DEV__) {
  AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      if (raw === "off") publish(false);
    })
    .catch(() => undefined);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDebugFriendsOn(): boolean {
  return useSyncExternalStore(subscribe, () => isOn);
}

export function setDebugFriendsOn(next: boolean): void {
  publish(next);
  AsyncStorage.setItem(STORAGE_KEY, next ? "on" : "off").catch(() => undefined);
}

/** Removing, blocking or reporting one must not write to the real database. */
export function isDebugFriend(id: string): boolean {
  return __DEV__ && id.startsWith(ID_PREFIX);
}

/** One of each thing the map can show. Rooms are by their id on the server. */
function inventedFriends(now: Date): Friend[] {
  const piazza = "2193ae6f-b988-414f-961f-014ebf69a807";
  const person = (
    number: number,
    name: string,
    color: string,
    place: { roomId?: string; floor?: number; minutesAgo?: number; lessonRoom?: string },
  ): Friend => ({
    id: `${ID_PREFIX}${String(number).padStart(2, "0")}`,
    name,
    class: "TESTI",
    code: "000000",
    color,
    location: null,
    floor: place.floor ?? null,
    room_id: place.roomId ?? null,
    lastSeen:
      place.minutesAgo === undefined
        ? null
        : new Date(now.getTime() - place.minutesAgo * 60_000).toISOString(),
    lessons: place.lessonRoom
      ? [
          {
            id: `debug-${number}`,
            date: formatLocalISO(now),
            // All day, so that it can be looked at in the evening as well.
            start: "00:00",
            end: "23:59",
            subject: "Testitunti",
            code: "TESTI.1",
            room: place.lessonRoom,
          },
        ]
      : [],
  });

  return [
    // Three in one place, which the map spreads into a ring.
    person(1, "Testi Aino", "#E4572E", { roomId: piazza, floor: 1, minutesAgo: 0 }),
    person(2, "Testi Eero", "#2E86AB", { roomId: piazza, floor: 1, minutesAgo: 1 }),
    person(3, "Testi Leevi", "#3BB273", { roomId: piazza, floor: 1, minutesAgo: 2 }),
    // Liikuntasali.
    person(4, "Testi Oona", "#8E5BD0", {
      roomId: "5391fdc4-147f-4d04-aaf8-7c8af5f0f571",
      floor: 0,
      minutesAgo: 0,
    }),
    // 2313, heard a while ago.
    person(5, "Testi Veikko", "#F2C14E", {
      roomId: "02c4463d-26c3-438d-8e82-e1b5372b9a17",
      floor: 2,
      minutesAgo: 12,
    }),
    // 3142, with a name too long for a row.
    person(6, "Testi Maximiliana Esimerkki-Pitkäniemi", "#D6498F", {
      roomId: "14dde73a-8250-48e5-98f3-54b9ed761176",
      floor: 3,
      minutesAgo: 0,
    }),
    // Known only from a timetable.
    person(7, "Testi Hilla", "#1B998B", { lessonRoom: "4219" }),
    // Last heard three days ago, so not on the map, only in the count.
    person(8, "Testi Urho", "#6C757D", { roomId: piazza, floor: 1, minutesAgo: 3 * 24 * 60 }),
  ];
}

/** The real friends, with the invented ones after them in a development build. */
export function useWithDebugFriends(friends: Friend[], now: Date): Friend[] {
  const on = useDebugFriendsOn();
  return useMemo(
    () => (__DEV__ && on ? [...friends, ...inventedFriends(now)] : friends),
    [friends, now, on],
  );
}
