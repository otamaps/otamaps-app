/**
 * Rooms that are in the school and not in the map data. The app adds them to
 * those it has downloaded, and takes them out of the solid walls that the
 * editor has in their place. Once the editor has a room by the same name, that
 * one is used and the walls are left alone.
 */

import { wcKind } from "./mapRoomStyleCore";
import { type LngLat, ringCentre } from "./mapShapeCore";
import { toMetres } from "./piazzaCore";
import { withTheatreStore } from "./theatreCore";
import { type Cutter, cutter, type Place, type Range } from "./wallCutCore";

type MapRoom = {
  id?: unknown;
  title?: unknown;
  room_number?: unknown;
  floor?: unknown;
  geometry?: unknown;
};

const ACCESSIBLE_WC_ID = "634d423b-ccbd-4617-9773-9488819270eb";
const ACCESSIBLE_WC_TITLE = "WC | Esteetön";
/**
 * It is the square behind the pocket in Temekäytävä, against the end of the
 * men's WC. In metres from the hallway along that end, and out from it: up to
 * the middles of the walls, and inside them.
 */
const ROOM_M: [along: Range, out: Range] = [[2.32, 4.72], [0, 2.6]];
const INSIDE_M: [along: Range, out: Range] = [[2.47, 4.6], [0.11, 2.48]];

const METRES_PER_DEGREE = 111_320;

const ringOf = (room: MapRoom | undefined) =>
  (room?.geometry as { coordinates?: LngLat[][] } | null | undefined)?.coordinates?.[0];

const isTitled = (room: MapRoom, title: string) =>
  String(room.title ?? "").trim().toLowerCase() === title.toLowerCase();

/** Metres along the western end of the men's WC in Temekäytävä, from the hallway in the south, and out from it. */
function besideMensWc(rooms: MapRoom[]): { wc: MapRoom; place: Place } | null {
  const hallway = rooms.find((room) => isTitled(room, "Temekäytävä"));
  const centre = ringCentre(ringOf(hallway));
  if (!hallway || !centre) return null;
  const far = (room: MapRoom) => {
    const middle = ringCentre(ringOf(room));
    return middle ? Math.hypot(...toMetres(centre, middle)) : Infinity;
  };
  const [wc] = rooms
    .filter(
      (room) => room.floor === hallway.floor && wcKind(room.title, room.room_number) === "men",
    )
    .sort((a, b) => far(a) - far(b));
  const ring = ringOf(wc);
  if (!wc || ring?.length !== 5) return null;
  // The two corners furthest west, from the south.
  const [[lng, lat], north] = ring
    .slice(0, 4)
    .sort((a, b) => a[0] - b[0])
    .slice(0, 2)
    .sort((a, b) => a[1] - b[1]);
  const [x, y] = toMetres([lng, lat], north);
  const length = Math.hypot(x, y);
  const [east, up] = [x / length, y / length];
  const perLng = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  const place: Place = (along, out) => [
    lng + (along * east - out * up) / perLng,
    lat + (along * up + out * east) / METRES_PER_DEGREE,
  ];
  return { wc, place };
}

function withAccessibleWc<T extends MapRoom & { id: string }>(rooms: T[]): T[] {
  const beside = besideMensWc(rooms);
  if (!beside || rooms.some((room) => isTitled(room, ACCESSIBLE_WC_TITLE))) return rooms;
  const { wc, place } = beside;
  const [[a0, a1], [o0, o1]] = ROOM_M;
  const ring = [place(a0, o0), place(a1, o0), place(a1, o1), place(a0, o1)];
  const added = {
    ...(wc as T),
    id: ACCESSIBLE_WC_ID,
    title: ACCESSIBLE_WC_TITLE,
    room_number: null,
    description: "",
    seats: null,
    equipment: null,
    wilma_id: null,
    image_url: null,
    schedule: null,
    geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
  };
  return [...rooms, added];
}

/** The downloaded rooms with those that the map data lacks. */
export function withAddedRooms<T extends MapRoom & { id: string }>(rooms: T[]): T[] {
  return withAccessibleWc(withTheatreStore(rooms));
}

/** Takes the inside of the added WC out of the block it is in, or `null` when none was added to this floor. */
export function accessibleWcOpening(floor: number | null, rooms: MapRoom[]): Cutter | null {
  if (!rooms.some((room) => room.id === ACCESSIBLE_WC_ID && room.floor === floor)) return null;
  const beside = besideMensWc(rooms);
  return beside && cutter(beside.place, ...INSIDE_M);
}
