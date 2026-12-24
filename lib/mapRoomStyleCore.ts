/**
 * What kind of space a map room is, for how the indoor map draws it.
 *
 * The `rooms.type` column is empty for every room in production, so the kind
 * is read from what the rooms do carry: their title, and the fill colour the
 * map editor saved. The editor only ever saves three greys and blues — a
 * room, a WC, and an open area such as a corridor — so any other colour was
 * picked by hand for that one room (Helmet's orange) and is kept as it is.
 */

export type RoomCategory =
  | "classroom"
  | "open"
  | "wc"
  | "lift"
  | "food"
  | "library"
  | "office"
  | "sport"
  | "storage"
  | "custom";

export type WcKind = "wc" | "women" | "men";

/** The editor's own fills, which say nothing beyond room / WC / open area. */
const EDITOR_ROOM_FILL = "#eff2f7";
const EDITOR_WC_FILL = "#e7f0ff";
const EDITOR_OPEN_FILL = "#f7fafe";

const HEX_COLOUR = /^#([a-f0-9]{6}|[a-f0-9]{3})$/;

function normalise(value: unknown): string {
  return value == null ? "" : String(value).trim().toLowerCase();
}

function includesAny(text: string, needles: string[]): boolean {
  return needles.some((needle) => text.includes(needle));
}

/** A colour the editor did not choose by default, or `null`. */
export function customRoomColour(colour: unknown): string | null {
  const value = normalise(colour);
  if (!HEX_COLOUR.test(value)) return null;
  if (
    value === EDITOR_ROOM_FILL ||
    value === EDITOR_WC_FILL ||
    value === EDITOR_OPEN_FILL
  ) {
    return null;
  }
  return value;
}

/** Which WC a room is, or `null` when it is not one. */
export function wcKind(title: unknown, roomNumber?: unknown): WcKind | null {
  const text = `${normalise(title)} ${normalise(roomNumber)}`;
  if (!/\bwc\b/.test(text)) return null;
  if (text.includes("naiset")) return "women";
  if (text.includes("miehet")) return "men";
  return "wc";
}

export function roomCategory(
  title: unknown,
  roomNumber: unknown,
  colour: unknown,
): RoomCategory {
  if (customRoomColour(colour)) return "custom";
  if (wcKind(title, roomNumber)) return "wc";

  const text = `${normalise(title)} ${normalise(roomNumber)}`;
  if (text.includes("hissi")) return "lift";
  if (includesAny(text, ["linjasto", "ruokala", "kahvio"])) return "food";
  if (text.includes("kirjasto")) return "library";
  if (includesAny(text, ["liikuntasali", "kuntosali", "pukkari", "pukuhuone"])) {
    return "sport";
  }
  if (
    includesAny(text, [
      "rehtori",
      "kanslia",
      "opehuone",
      "opettajat",
      "opo",
      "terveydenhoit",
      "lääkäri",
      "odotushuone",
      "sivari",
      "erityisopettaja",
      "it-tuki",
    ])
  ) {
    return "office";
  }
  if (text.includes("varasto")) return "storage";
  if (
    normalise(colour) === EDITOR_OPEN_FILL ||
    includesAny(text, ["käytävä", "piazza", "nurkka", "hengailu", "aula"])
  ) {
    return "open";
  }
  return "classroom";
}

/**
 * The room's main label: its number, or its name when it has no number. WCs
 * and lifts are named by what they are, as their titles vary by room.
 */
export function roomLabel(
  title: unknown,
  roomNumber: unknown,
  category: RoomCategory,
): string {
  if (category === "wc") return "WC";
  if (category === "lift") return "Hissi";
  const number = roomNumber == null ? "" : String(roomNumber).trim();
  if (number) return number;
  return title == null ? "" : String(title).trim();
}

/**
 * The smaller second line under a room number: the room's name, when it adds
 * something. "Opetustila" ("teaching space") is the editor's placeholder name
 * and says nothing a room number does not. Under "WC" it is whose WC it is.
 */
export function roomSubtitle(title: unknown, roomNumber: unknown): string {
  const wc = wcKind(title, roomNumber);
  if (wc) return wc === "women" ? "Naiset" : wc === "men" ? "Miehet" : "";
  const number = roomNumber == null ? "" : String(roomNumber).trim();
  const name = title == null ? "" : String(title).trim();
  if (!number || !name) return "";
  if (name.toLowerCase() === number.toLowerCase()) return "";
  if (name.toLowerCase() === "opetustila") return "";
  return name;
}
