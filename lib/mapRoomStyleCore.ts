/**
 * What kind of space a map room is, for how the indoor map draws it.
 *
 * The `rooms.type` column is empty for every room in production, so the kind
 * is read from what the rooms do carry: their title, and the fill colour the
 * map editor saved. The editor only ever saves three greys and blues — a
 * room, a WC, and an open area such as a corridor — so any other colour was
 * picked by hand for that one room and is kept as it is.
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
  | "theatre"
  | "custom";

export type WcKind = "wc" | "women" | "men" | "accessible";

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

/** Part of the way from one `#RRGGBB` colour to another: 0 is the first, 1 the second. */
export function mixedColour(from: string, to: string, share: number): string {
  const channels = [1, 3, 5].map((at) => {
    const start = parseInt(from.slice(at, at + 2), 16);
    const end = parseInt(to.slice(at, at + 2), 16);
    return Math.round(start + (end - start) * Math.min(share, 1));
  });
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

/** A `#RRGGBB` colour mixed with white: 0 leaves it alone, 1 is white. */
export function lighterColour(colour: string, amount: number): string {
  return mixedColour(colour, "#ffffff", amount);
}

/** A layer of the basemap's style, as far as it is changed here. */
type BaseLayer = {
  id?: string;
  type?: string;
  "source-layer"?: string;
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
};
type BaseColours = {
  buildings: string;
  basemap: { ground: string; greenery: string; path: string } | null;
};

const GROUND_LAYERS = ["Background", "Residential", "Bridge", "Pier"];
const GREENERY_LAYERS = ["Forest", "Grass", "Wood", "Sand"];
const PATH_LAYERS = ["Path", "Path minor"];

/** A layer of MapTiler's style as this map wants it: no shops or bus stops, and in its own colours. */
export function baseMapLayer<T extends BaseLayer>(layer: T, { buildings, basemap }: BaseColours): T {
  const painted = (paint: Record<string, unknown>) => ({
    ...layer,
    paint: { ...layer.paint, ...paint },
  });
  if (layer["source-layer"] === "poi") {
    return { ...layer, layout: { ...layer.layout, visibility: "none" } };
  }
  // Hallways that nobody has drawn as rooms show the basemap's own
  // building, whose brown fill looked like a hole in the floor.
  if (layer["source-layer"] === "building" && layer.type === "fill") {
    return painted({ "fill-color": buildings, "fill-opacity": 1 });
  }
  const id = layer.id ?? "";
  if (!basemap) return layer;
  if (GROUND_LAYERS.includes(id)) {
    return painted({ [layer.type === "fill" ? "fill-color" : "background-color"]: basemap.ground });
  }
  if (GREENERY_LAYERS.includes(id)) {
    return painted({ "fill-color": basemap.greenery, "fill-opacity": 0.8 });
  }
  if (PATH_LAYERS.includes(id)) return painted({ "line-color": basemap.path });
  return layer;
}

/** Which WC a room is, or `null` when it is not one. */
export function wcKind(title: unknown, roomNumber?: unknown): WcKind | null {
  const text = `${normalise(title)} ${normalise(roomNumber)}`;
  if (!/\bwc\b/.test(text)) return null;
  if (text.includes("naiset")) return "women";
  if (text.includes("miehet")) return "men";
  if (text.includes("esteetön")) return "accessible";
  return "wc";
}

/**
 * Whether a room is black inside, floor and all: Otasali, and what lies behind
 * its stage, which is its store and a music room. 1518 is a music room too and is not.
 */
export function isBlackRoom(title: unknown, roomNumber: unknown): boolean {
  return (
    includesAny(normalise(title), ["otasali", "temevarasto"]) ||
    normalise(roomNumber) === "1504"
  );
}

/** Studio has black walls like those, but a grey carpet. */
export function isStudio(title: unknown): boolean {
  return normalise(title) === "studio";
}

/** The library, which has a floor of its own colour on floor 1. */
export function isHelmet(title: unknown): boolean {
  return normalise(title) === "helmet";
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
  if (text.includes("otasali")) return "theatre";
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

/** Its number in the map data is 2, which means nothing to anyone. Everyone knows it by its name. */
const isKnownByName = (title: unknown) => normalise(title) === "harrin koppi";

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
  if (number && !isKnownByName(title)) return number;
  return title == null ? "" : String(title).trim();
}

/**
 * The smaller second line under a room number: the room's name, when it adds
 * something. "Opetustila" ("teaching space") is the editor's placeholder name
 * and says nothing a room number does not. Under "WC" it is whose WC it is.
 */
export function roomSubtitle(title: unknown, roomNumber: unknown): string {
  const wc = wcKind(title, roomNumber);
  if (wc) return { women: "Naiset", men: "Miehet", accessible: "Esteetön", wc: "" }[wc];
  const number = roomNumber == null ? "" : String(roomNumber).trim();
  const name = title == null ? "" : String(title).trim();
  if (!number || !name || isKnownByName(title)) return "";
  if (name.toLowerCase() === number.toLowerCase()) return "";
  if (name.toLowerCase() === "opetustila") return "";
  return name;
}
