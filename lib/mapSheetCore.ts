/**
 * What the map's sheet, search and room card work out from plain data: the
 * lesson worth pointing at, which room a Wilma room name means, whether a
 * room is in use, and which rooms a search shortcut stands for. Pure — no
 * React Native, no `@/` imports — as its test build compiles it on its own.
 */
import { roomCategory, type RoomCategory } from "./mapRoomStyleCore";

/** The few room fields these helpers read. */
export type SheetRoom = {
  id: string;
  room_number: string | null;
  title: string | null;
  floor: number | null;
  color?: string | null;
};

/** A lesson as the timetable lists it. Times are `HH:MM`. */
export type SheetLesson = {
  start: string;
  end: string;
  title: string;
  code: string;
  room: string;
};

function minutesOf(clock: string): number {
  const [hours, minutes] = clock.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

/** `HH:MM` as Finnish writes a time: `10.15`, `8.05`. */
export function finnishTime(clock: string): string {
  const [hours, minutes] = clock.split(":");
  return `${Number(hours)}.${minutes ?? "00"}`;
}

export type LessonPick = {
  lesson: SheetLesson;
  /** `next` before it starts, `now` while it is on. */
  when: "next" | "now";
  /** Minutes until it starts, or until it ends while it is on. */
  minutes: number;
};

/**
 * The lesson the map should point at. The next one to start, because during a
 * lesson you are already in its room; the current one once nothing follows
 * it; nothing after the day's last lesson.
 */
export function pickLesson(
  lessons: SheetLesson[],
  nowClock: string,
): LessonPick | null {
  const now = minutesOf(nowClock);
  const sorted = [...lessons].sort(
    (a, b) => minutesOf(a.start) - minutesOf(b.start),
  );
  const next = sorted.find((lesson) => minutesOf(lesson.start) > now);
  if (next) {
    return { lesson: next, when: "next", minutes: minutesOf(next.start) - now };
  }
  const current = sorted.find(
    (lesson) => minutesOf(lesson.start) <= now && now < minutesOf(lesson.end),
  );
  if (current) {
    return {
      lesson: current,
      when: "now",
      minutes: minutesOf(current.end) - now,
    };
  }
  return null;
}

/** Loose match key for a room name or number written as free text. */
export function normalizeRoomText(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * The room a free-text room name means. Wilma does not share the map's room
 * ids, so its "2239" or "2239 Biologia" is matched by number, then by name,
 * then by a number contained in the text.
 */
export function matchRoomByText<T extends SheetRoom>(
  rooms: T[],
  text: string | null | undefined,
): T | null {
  const query = normalizeRoomText(text);
  if (!query) return null;
  return (
    rooms.find((room) => normalizeRoomText(room.room_number) === query) ??
    rooms.find((room) => normalizeRoomText(room.title) === query) ??
    rooms.find((room) => {
      const number = normalizeRoomText(room.room_number);
      return number.length > 0 && (query.includes(number) || number.includes(query));
    }) ??
    null
  );
}

/** A room's name as the card and search show it: `2239 Biologia`. */
export function roomDisplayName(room: SheetRoom): string {
  const number = (room.room_number ?? "").trim();
  const title = (room.title ?? "").trim();
  if (!number) return title || "Tila";
  if (!title) return number;
  const lower = title.toLocaleLowerCase("fi-FI");
  if (lower === number.toLocaleLowerCase("fi-FI") || lower === "opetustila") {
    return number;
  }
  return `${number} ${title}`;
}

const CATEGORY_NAMES: Record<RoomCategory, string> = {
  classroom: "Opetustila",
  open: "Yleinen tila",
  wc: "WC",
  lift: "Hissi",
  food: "Ruokailu",
  library: "Kirjasto",
  office: "Toimisto",
  sport: "Liikunta",
  storage: "Varasto",
  theatre: "Teatterisali",
  custom: "Tila",
};

/** The kind of room and its floor, for the line under its name. */
export function roomKindLine(room: SheetRoom): string {
  const kind = CATEGORY_NAMES[roomCategory(room.title, room.room_number, room.color)];
  return room.floor == null ? kind : `${kind} · ${room.floor}. kerros`;
}

/** A booking of a room. Times are `HH:MM`. */
export type Booking = { start: string; end: string };

export type Occupancy =
  | { state: "busy"; until: string }
  | { state: "free"; nextStart: string | null };

/**
 * Whether a room is in use now, from its bookings for today. Back-to-back
 * bookings count as one, so "free at" is when the room really empties.
 */
export function roomOccupancy(bookings: Booking[], nowClock: string): Occupancy {
  const now = minutesOf(nowClock);
  const sorted = [...bookings].sort(
    (a, b) => minutesOf(a.start) - minutesOf(b.start),
  );
  const current = sorted.find(
    (booking) => minutesOf(booking.start) <= now && now < minutesOf(booking.end),
  );
  if (!current) {
    const next = sorted.find((booking) => minutesOf(booking.start) > now);
    return { state: "free", nextStart: next?.start ?? null };
  }
  let until = current.end;
  for (const booking of sorted) {
    if (
      minutesOf(booking.start) <= minutesOf(until) &&
      minutesOf(booking.end) > minutesOf(until)
    ) {
      until = booking.end;
    }
  }
  return { state: "busy", until };
}

/** The first line of a room's card: whether it is free, and until when. */
export function occupancyText(occupancy: Occupancy): string {
  if (occupancy.state === "busy") return `Käytössä ${finnishTime(occupancy.until)} asti`;
  return occupancy.nextStart
    ? `Vapaa ${finnishTime(occupancy.nextStart)} asti`
    : "Vapaa loppupäivän";
}

/** The shortcuts under "Etsi koulusta". */
export type PlaceShortcut =
  | "wc"
  | "food"
  | "library"
  | "opo"
  | "health"
  | "office"
  | "sport"
  | "lift";

function roomText(room: SheetRoom): string {
  return `${room.title ?? ""} ${room.room_number ?? ""}`.toLocaleLowerCase("fi-FI");
}

/** Whether a room is what a shortcut stands for. */
export function roomMatchesShortcut(room: SheetRoom, shortcut: PlaceShortcut): boolean {
  const category = roomCategory(room.title, room.room_number, room.color);
  const text = roomText(room);
  switch (shortcut) {
    case "wc":
      return category === "wc";
    case "food":
      return category === "food";
    case "library":
      return category === "library";
    case "lift":
      return category === "lift";
    case "opo":
      return /\bopo\b/.test(text) || text.includes("opinto-ohjaa");
    case "health":
      return text.includes("terveydenhoit");
    case "office":
      return text.includes("kanslia");
    case "sport":
      return text.includes("liikuntasali") || text.includes("kuntosali");
  }
}

/**
 * The rooms a shortcut stands for, nearest floor first: the floor you are
 * on, then the floors closest to it, and by number within a floor.
 */
export function roomsForShortcut<T extends SheetRoom>(
  rooms: T[],
  shortcut: PlaceShortcut,
  nearFloor: number,
): T[] {
  return rooms
    .filter((room) => roomMatchesShortcut(room, shortcut))
    .sort((a, b) => {
      const distance =
        Math.abs((a.floor ?? 99) - nearFloor) - Math.abs((b.floor ?? 99) - nearFloor);
      if (distance !== 0) return distance;
      return roomDisplayName(a).localeCompare(roomDisplayName(b), "fi-FI");
    });
}

/** Most recent first, without repeats, at most `limit`. */
export function pushRecent(ids: string[], id: string, limit = 5): string[] {
  return [id, ...ids.filter((existing) => existing !== id)].slice(0, limit);
}
