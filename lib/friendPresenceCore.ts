/**
 * Pure: compiled alone for `yarn test:friend-presence`, so it imports only
 * relative, dependency-free files.
 *
 * The one rule for where a friend is, read by the map's pins, the friends
 * list, the floor badges, the room card and the friend card. Each used to
 * decide for itself and none looked at the age of the position, so a friend
 * last heard three weeks ago stood on the map as if they were there now.
 */
import { finnishTime, normalizeRoomText, type SheetRoom } from "./mapSheetCore";

/** Up to this old, a position is where the friend is now. */
export const LIVE_MS = 5 * 60_000;
/** Up to this old, it is still worth a pin, with its age beside it. */
export const RECENT_MS = 30 * 60_000;

export type PresenceLesson = {
  /** `YYYY-MM-DD`. */
  date: string;
  /** `HH:MM`. */
  start: string;
  end: string;
  room: string;
};

export type PresenceFriend = {
  location: [number, number] | null;
  floor: number | null;
  /** When the position was reported, as an ISO timestamp. */
  lastSeen: string | null;
  room_id?: string | null;
  /** Lessons shared for this very week. Never an older week's stand-ins. */
  lessons?: PresenceLesson[];
};

export type FriendPlace =
  | {
      kind: "live" | "recent";
      roomId: string | null;
      /** The room's number or name, `null` when the beacon has no room. */
      room: string | null;
      floor: number | null;
      seenAt: number;
    }
  | {
      /** Where their shared timetable puts them. Nobody has seen them there. */
      kind: "lesson";
      roomId: string | null;
      room: string | null;
      floor: number | null;
      /** `HH:MM`. */
      until: string;
    }
  | { kind: "unknown"; seenAt: number | null };

function roomLabel(room: SheetRoom): string | null {
  return room.room_number?.trim() || room.title?.trim() || null;
}

/**
 * The room a lesson names. Stricter than `matchRoomByText`, which also takes
 * part of a number for a match: good enough to help you find your own lesson,
 * but it would stand a friend in a room their timetable never mentioned.
 */
function lessonRoom<T extends SheetRoom>(rooms: T[], text: string): T | null {
  const whole = normalizeRoomText(text);
  if (!whole) return null;
  const words = text.split(/[^\p{L}\p{N}.]+/u).map(normalizeRoomText);
  const numbered = (match: (number: string) => boolean) =>
    rooms.find((room) => {
      const number = normalizeRoomText(room.room_number);
      return number !== "" && match(number);
    });
  return (
    numbered((number) => number === whole) ??
    rooms.find((room) => normalizeRoomText(room.title) === whole) ??
    numbered((number) => words.includes(number)) ??
    null
  );
}

function clockMinutes(clock: string): number {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + (minutes || 0);
}

function localISO(date: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function friendPlace(
  friend: PresenceFriend,
  rooms: SheetRoom[],
  now: Date,
): FriendPlace {
  const parsed = friend.lastSeen ? Date.parse(friend.lastSeen) : NaN;
  const seenAt = Number.isFinite(parsed) ? parsed : null;

  if ((friend.location || friend.room_id) && seenAt !== null) {
    // The server's clock can be ahead of the phone's: a negative age is new.
    const age = now.getTime() - seenAt;
    if (age <= RECENT_MS) {
      const room = rooms.find((candidate) => candidate.id === friend.room_id);
      return {
        kind: age <= LIVE_MS ? "live" : "recent",
        roomId: room?.id ?? null,
        room: room ? roomLabel(room) : null,
        floor: friend.floor,
        seenAt,
      };
    }
  }

  const today = localISO(now);
  const minute = now.getHours() * 60 + now.getMinutes();
  // Two can overlap (ryhmänohjaus is laid over the ordinary timetable); the
  // one ending first is the one going on.
  const lesson = (friend.lessons ?? [])
    .filter(
      (candidate) =>
        candidate.date === today &&
        clockMinutes(candidate.start) <= minute &&
        minute < clockMinutes(candidate.end),
    )
    .sort((a, b) => clockMinutes(a.end) - clockMinutes(b.end))[0];
  if (lesson) {
    const room = lessonRoom(rooms, lesson.room);
    return {
      kind: "lesson",
      roomId: room?.id ?? null,
      room: (room && roomLabel(room)) || lesson.room.trim() || null,
      floor: room?.floor ?? null,
      until: lesson.end,
    };
  }

  return { kind: "unknown", seenAt };
}

/** How long ago, short enough for a list row: "12 min sitten", "eilen". */
export function seenAgo(seenAt: number, now: Date): string {
  const minutes = Math.floor((now.getTime() - seenAt) / 60_000);
  if (minutes < 1) return "nyt";
  if (minutes < 60) return `${minutes} min sitten`;

  const seen = new Date(seenAt);
  const midnight = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  // Rounded, as a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((midnight(now) - midnight(seen)) / 86_400_000);
  if (days === 0) {
    return `tänään ${seen.getHours()}.${String(seen.getMinutes()).padStart(2, "0")}`;
  }
  if (days === 1) return "eilen";
  if (days < 7) return `${days} päivää sitten`;
  const date = `${seen.getDate()}.${seen.getMonth() + 1}.`;
  return seen.getFullYear() === now.getFullYear() ? date : `${date}${seen.getFullYear()}`;
}

/** One line, for the friends list and search. */
export function friendPlaceLabel(place: FriendPlace, now: Date): string {
  switch (place.kind) {
    case "live":
      return `${place.room ?? "Koulussa"} · Nyt`;
    case "recent":
      return `${place.room ?? "Koulussa"} · ${seenAgo(place.seenAt, now)}`;
    case "lesson":
      return `${place.room ?? "Tunnilla"} · Lukujärjestyksen mukaan`;
    case "unknown":
      return place.seenAt === null ? "Ei sijaintia" : `Viimeksi ${seenAgo(place.seenAt, now)}`;
  }
}

/** Two lines, for the friend card, which has room to say how it is known. */
export function friendPlaceDetails(
  place: FriendPlace,
  now: Date,
): { title: string; detail: string | null } {
  switch (place.kind) {
    case "live":
      return {
        title: place.room ? `Luokassa ${place.room}` : "Koulussa",
        detail: `Päivitetty ${seenAgo(place.seenAt, now)}`,
      };
    case "recent":
      return {
        title: place.room ? `Viimeksi luokassa ${place.room}` : "Viimeksi koulussa",
        detail: `Päivitetty ${seenAgo(place.seenAt, now)}`,
      };
    case "lesson":
      return {
        title: place.room ? `Tunnilla ${place.room}` : "Tunnilla",
        detail: `Lukujärjestyksen mukaan, ${finnishTime(place.until)} asti`,
      };
    case "unknown":
      return place.seenAt === null
        ? { title: "Ei sijaintia", detail: null }
        : {
            title: "Ei tuoretta sijaintia",
            detail: `Viimeksi paikannettu ${seenAgo(place.seenAt, now)}`,
          };
  }
}

const RANK: Record<FriendPlace["kind"], number> = { live: 0, recent: 1, lesson: 2, unknown: 3 };

/**
 * The friends you could go and find first, then the rest. By name among the
 * live and the ones in a lesson, so the rows do not trade places each time a
 * phone reports; by how lately they were seen otherwise.
 */
export function comparePlaced(
  a: { name: string; place: FriendPlace },
  b: { name: string; place: FriendPlace },
): number {
  const rank = RANK[a.place.kind] - RANK[b.place.kind];
  if (rank !== 0) return rank;
  if (
    (a.place.kind === "recent" || a.place.kind === "unknown") &&
    (b.place.kind === "recent" || b.place.kind === "unknown")
  ) {
    const seen = (b.place.seenAt ?? 0) - (a.place.seenAt ?? 0);
    if (seen !== 0) return seen;
  }
  return a.name.localeCompare(b.name, "fi-FI");
}
