/**
 * Which colour everything on a floor of the indoor map has. The map draws a
 * floor in two ways, flat on the ground and as a model that floats in when you
 * change floor (`floorModelCore`), and the two have to look the same.
 */

import { isOnRedCarpet, liftHall, floorOutline, redCarpet, withHole } from "./floorOutlineCore";
import {
  customRoomColour,
  lighterColour,
  mixedColour,
  type RoomCategory,
  roomCategory,
} from "./mapRoomStyleCore";
import { type LngLat, ringCentre } from "./mapShapeCore";
import type { RaisedShape, SunkenFace } from "./piazzaCore";
import type { TheatreKind } from "./theatreCore";

/** The part of `mapColors` in `constants/theme.ts` that floors are drawn with. */
export type FloorPalette = {
  night: { colour: string; share: number };
  classroom: string;
  open: string;
  wcFloor: string;
  floors: Partial<Record<number, { hall: string; room: string }>>;
  redCarpet: string;
  wall: string;
  plinth: string;
  furniture: string;
  stairs: string;
  wood: string;
  woodDeep: string;
  woodEdge: string;
  column: string;
  table: string;
  chairRed: string;
  chairOrange: string;
  chairYellow: string;
  sofa: string;
  locker: string;
  lockerEdge: string;
  stairShade: string;
  theatre: string;
  theatreDark: string;
  theatreStep: string;
  theatreStepEdge: string;
  theatreMixer: string;
  theatreScreen: string;
  seatPlum: string;
  seatRed: string;
  seatOrange: string;
};

/** How far a colour picked in the editor is mixed with white: Helmet's orange shouted. */
const CUSTOM_COLOUR_LIGHTER = 0.25;
/** How much of the floor's colour is lost in the shadow of a table or a staircase. */
const SHADOW_DARKNESS = 0.16;

/**
 * Each floor in the colour of its real one: stone downstairs, with a red
 * carpet in the west, and carpet above. A floor that is not listed is neutral.
 */
export function floorColours(palette: FloorPalette, floor: number): { hall: string; room: string } {
  return palette.floors[floor] ?? { hall: palette.open, room: palette.classroom };
}

/**
 * One tint for WCs and the corridor's own for the areas you walk through.
 * Every other room is the same, so that the blue of your lesson is what stands
 * out. A colour picked by hand in the editor (Helmet's orange) is kept.
 */
export function roomColour(
  palette: FloorPalette,
  floor: number,
  category: RoomCategory,
  picked: unknown,
  centre: LngLat | null,
): string {
  const { hall, room } = floorColours(palette, floor);
  switch (category) {
    case "custom": {
      const custom = customRoomColour(picked);
      if (!custom) return room;
      const { colour, share } = palette.night;
      return mixedColour(lighterColour(custom, CUSTOM_COLOUR_LIGHTER), colour, share);
    }
    case "wc":
      return palette.wcFloor;
    case "open":
      return centre && isOnRedCarpet(floor, centre) ? palette.redCarpet : hall;
    case "theatre":
      return palette.theatre;
    // The lifts stand on stone on every floor.
    case "lift":
      return palette.floors[1]?.room ?? room;
    default:
      return room;
  }
}

/** The colour of a room as it is in the database. */
export function colourOfRoom(
  palette: FloorPalette,
  floor: number,
  room: { title?: unknown; room_number?: unknown; color?: unknown; geometry?: unknown },
): string {
  const category = roomCategory(
    room.title as string | null,
    room.room_number as string | null,
    room.color as string | null,
  );
  const ring = (room.geometry as { coordinates?: unknown[] } | null)?.coordinates?.[0];
  return roomColour(palette, floor, category, room.color, ringCentre(ring));
}

/**
 * The floor under the rooms, from the bottom up: its whole outline, stone
 * round the lifts, and the red carpet in the west of floor 1. `null` for a
 * floor whose outline is not known.
 */
export function groundPieces(
  palette: FloorPalette,
  floor: number,
  hole?: LngLat[],
): { rings: LngLat[][]; colour: string }[] | null {
  const outline = floorOutline(floor);
  if (!outline) return null;
  const { hall } = floorColours(palette, floor);
  const lifts = liftHall(floor);
  const carpet = redCarpet(floor);
  return [
    { rings: withHole(outline, hole), colour: hall },
    ...(lifts ? [{ rings: [lifts], colour: palette.floors[1]?.hall ?? hall }] : []),
    ...(carpet ? [{ rings: [carpet], colour: palette.redCarpet }] : []),
  ];
}

type PiazzaKind = RaisedShape["properties"]["kind"] | SunkenFace["kind"];

/** Everything in and round Piazza, by kind. `floor` is the one you are on. */
export function piazzaColours(palette: FloorPalette, floor: number): Record<PiazzaKind, string> {
  const shaded = (colour: string) => mixedColour(colour, palette.stairShade, SHADOW_DARKNESS);
  const floorInShadow = shaded(floorColours(palette, floor).hall);
  return {
    wood: palette.wood,
    woodSide: palette.woodDeep,
    gap: palette.woodEdge,
    tread: palette.wood,
    nosing: palette.woodEdge,
    side: palette.woodDeep,
    column: palette.column,
    wall: palette.wall,
    railing: palette.wall,
    // The paler wood is lost against floor 2's carpet.
    handrail: palette.woodDeep,
    table: palette.table,
    roundTable: palette.table,
    chairWhite: palette.table,
    chairRed: palette.chairRed,
    chairOrange: palette.chairOrange,
    chairYellow: palette.chairYellow,
    sofa: palette.sofa,
    locker: palette.locker,
    lockerEdge: palette.lockerEdge,
    stairShadow: floorInShadow,
    tableShadow: floorInShadow,
    deckShadow: shaded(palette.wood),
  };
}

/** Everything that stands in Otasali, by kind. */
export function theatreColours(palette: FloorPalette): Record<TheatreKind, string> {
  return {
    seatRed: palette.seatRed,
    seatOrange: palette.seatOrange,
    seatPlum: palette.seatPlum,
    seatBack: palette.theatreDark,
    riser: palette.theatreStep,
    riserEdge: palette.theatreStepEdge,
    seatRail: palette.theatreStepEdge,
    curtain: palette.theatreDark,
    desk: palette.theatreStepEdge,
    mixer: palette.theatreMixer,
    screen: palette.theatreScreen,
  };
}
