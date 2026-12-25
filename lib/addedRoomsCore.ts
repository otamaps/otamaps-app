/**
 * Rooms that are in the school and not in the map data. The app adds them to
 * those it has downloaded, and takes them out of the solid walls that the
 * editor has in their place. Once the editor has a room by the same name, that
 * one is used and the walls are left alone.
 */

import { BIKE_STORE_ID, BIKE_STORE_RING, BIKE_STORE_TITLE } from "./bikeStoreCore";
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

const ACCESSIBLE_WC_TITLE = "WC | Esteetön";
/** One from the editor this near to an added one is the same. */
const SAME_M = 6;

/** An accessible WC: where it is, up to the middles of its walls, and inside them. */
type Spot = {
  id: string;
  /** The WC beside it, which it is like in everything but its place. */
  wc: MapRoom;
  place: Place;
  room: [along: Range, out: Range];
  inside: [along: Range, out: Range];
};

const TEMEKAYTAVA_ID = "634d423b-ccbd-4617-9773-9488819270eb";
/**
 * The first is the square behind the pocket in Temekäytävä, against the end of the
 * men's WC. In metres from the hallway along that end, and out from it: up to
 * the middles of the walls, and inside them.
 */
const ROOM_M: [along: Range, out: Range] = [[2.32, 4.72], [0, 2.6]];
const INSIDE_M: [along: Range, out: Range] = [[2.47, 4.6], [0.11, 2.48]];

/**
 * The second is between the women's and the men's WC across the hallway from
 * Helmet and OPK-huone, where the map data has 4.4 metres of solid wall. Farrukh
 * said that it is there, and that it fills all of that and is as deep as they are.
 */
const BY_HELMET_ID = "0a87bf1d-6ed2-4418-8de2-b4c6c8ae7086";
const WALL_M = 0.11;
/** Between the two, or they are not the ones with a room between them. */
const LEAST_BETWEEN_M = 3;
const MOST_BETWEEN_M = 7;

const METRES_PER_DEGREE = 111_320;

const ringOf = (room: MapRoom | undefined) =>
  (room?.geometry as { coordinates?: LngLat[][] } | null | undefined)?.coordinates?.[0];

const isTitled = (room: MapRoom, title: string) =>
  String(room.title ?? "").trim().toLowerCase() === title.toLowerCase();

/** Metres along the western end of the men's WC in Temekäytävä, from the hallway in the south, and out from it. */
function inTemekaytava(rooms: MapRoom[]): Spot | null {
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
  return { id: TEMEKAYTAVA_ID, wc, place, room: ROOM_M, inside: INSIDE_M };
}

/** Metres from the women's WC to the men's along the hallway, and out from it. */
function byHelmet(rooms: MapRoom[]): Spot | null {
  const helmet = rooms.find((room) => isTitled(room, "Helmet"));
  const library = ringCentre(ringOf(helmet));
  if (!helmet || !library) return null;
  const distance = (a: LngLat, b: LngLat) => Math.hypot(...toMetres(a, b));
  const nearest = (kind: string) => {
    const [wc] = rooms
      .filter((room) => room.floor === helmet.floor && wcKind(room.title, room.room_number) === kind)
      .flatMap((room) => {
        const centre = ringCentre(ringOf(room));
        return centre ? [{ room, centre, corners: ringOf(room)?.slice(0, 4) ?? [] }] : [];
      })
      .sort((a, b) => distance(library, a.centre) - distance(library, b.centre));
    return wc;
  };
  const [women, men] = [nearest("women"), nearest("men")];
  if (!women || !men) return null;
  /** The two corners towards the other one, from the hallway on. */
  const facing = (corners: LngLat[], other: LngLat) =>
    [...corners]
      .sort((a, b) => distance(a, other) - distance(b, other))
      .slice(0, 2)
      .sort((a, b) => distance(a, library) - distance(b, library));
  const [from, fromBack] = facing(women.corners, men.centre);
  const [to, toBack] = facing(men.corners, women.centre);
  const [length, depth] = [distance(from, to), distance(from, fromBack)];
  if (length < LEAST_BETWEEN_M || length > MOST_BETWEEN_M) return null;
  // The sides of the two are not quite in line with each other.
  const place: Place = (along, out) => {
    const [u, v] = [along / length, out / depth];
    return [0, 1].map(
      (axis) =>
        (from[axis] * (1 - u) + to[axis] * u) * (1 - v) +
        (fromBack[axis] * (1 - u) + toBack[axis] * u) * v,
    ) as LngLat;
  };
  return {
    id: BY_HELMET_ID,
    wc: men.room,
    place,
    room: [[0, length], [0, depth]],
    // Theirs end where the solid part behind them starts, with no wall in between.
    inside: [[WALL_M, length - WALL_M], [WALL_M, depth]],
  };
}

const spotsOf = (rooms: MapRoom[]) =>
  [inTemekaytava(rooms), byHelmet(rooms)].filter((spot) => !!spot);

/** What nobody has written down about a room that the map data lacks. */
const UNKNOWN = {
  room_number: null,
  description: "",
  seats: null,
  equipment: null,
  wilma_id: null,
  image_url: null,
  schedule: null,
};

function withBikeStore<T extends MapRoom & { id: string }>(rooms: T[]): T[] {
  const store = rooms.find((room) => room.floor === 0 && isTitled(room, "Varasto"));
  if (!store || rooms.some((room) => isTitled(room, BIKE_STORE_TITLE))) return rooms;
  const geometry = { type: "Polygon", coordinates: [BIKE_STORE_RING] };
  return [...rooms, { ...store, ...UNKNOWN, id: BIKE_STORE_ID, title: BIKE_STORE_TITLE, geometry }];
}

function withAccessibleWcs<T extends MapRoom & { id: string }>(rooms: T[]): T[] {
  const added = spotsOf(rooms).flatMap(({ id, wc, place, room: [[a0, a1], [o0, o1]] }) => {
    const middle = place((a0 + a1) / 2, (o0 + o1) / 2);
    const isThere = rooms.some((room) => {
      if (!isTitled(room, ACCESSIBLE_WC_TITLE)) return false;
      const centre = ringCentre(ringOf(room));
      return !centre || Math.hypot(...toMetres(centre, middle)) < SAME_M;
    });
    if (isThere) return [];
    const ring = [place(a0, o0), place(a1, o0), place(a1, o1), place(a0, o1)];
    return [
      {
        ...(wc as T),
        ...UNKNOWN,
        id,
        title: ACCESSIBLE_WC_TITLE,
        geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
      },
    ];
  });
  return added.length ? [...rooms, ...added] : rooms;
}

/** The hallway of the rooms 3100 to 3199, by the name that people use. */
const RENAMED: Record<string, string> = { "31xx-käytävä": "31-käytävä" };

function withKnownNames<T extends MapRoom>(rooms: T[]): T[] {
  const named = (value: unknown) => RENAMED[String(value ?? "").trim().toLowerCase()];
  if (!rooms.some((room) => named(room.title) || named(room.room_number))) return rooms;
  return rooms.map((room) => {
    const [title, number] = [named(room.title), named(room.room_number)];
    if (!title && !number) return room;
    return { ...room, ...(title && { title }), ...(number && { room_number: number }) };
  });
}

/** The downloaded rooms with those that the map data lacks, and with names put right. */
export function withAddedRooms<T extends MapRoom & { id: string }>(rooms: T[]): T[] {
  return withBikeStore(withAccessibleWcs(withTheatreStore(withKnownNames(rooms))));
}

/** Takes the insides of the WCs that were added to this floor out of the blocks they are in. */
export function accessibleWcOpenings(floor: number | null, rooms: MapRoom[]): Cutter[] {
  return spotsOf(rooms)
    .filter(({ id }) => rooms.some((room) => room.id === id && room.floor === floor))
    .map(({ place, inside }) => cutter(place, ...inside));
}
