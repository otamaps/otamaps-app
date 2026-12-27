/**
 * Which colour everything on a floor of the indoor map has. The map draws a
 * floor in two ways, flat on the ground and as a model that floats in when you
 * change floor (`floorModelCore`), and the two have to look the same.
 */

import { type BikeStoreKind, isBikeStore } from "./bikeStoreCore";
import type { FloorFurnitureKind } from "./floorFurnitureCore";
import { isOnOrangeCarpet, liftHall, floorOutline, orangeCarpet, withHoles } from "./floorOutlineCore";
import { stairwell } from "./liftHallCore";
import {
  customRoomColour,
  lighterColour,
  mixedColour,
  type RoomCategory,
  isBlackRoom,
  isHelmet,
  isStudio,
  roomCategory,
} from "./mapRoomStyleCore";
import { type LngLat, ringCentre } from "./mapShapeCore";
import type { RaisedShape, SunkenFace } from "./piazzaCore";
import type { EntranceFace, EntranceKind } from "./entranceCore";
import type { LibraryKind } from "./libraryCore";
import type { FrontKind } from "./roomFrontCore";
import type { SpiralFace, SpiralKind } from "./spiralStairsCore";
import type { StairsDownFace, StairsDownKind } from "./stairsDownCore";
import { type CourtKind, isSportsHall } from "./sportsHallCore";
import type { StudioKind } from "./studioCore";
import type { CornerKind } from "./temenurkkaCore";
import type { TheatreKind } from "./theatreCore";

/** The part of `mapColors` in `constants/theme.ts` that floors are drawn with. */
export type FloorPalette = {
  night: { colour: string; share: number };
  classroom: string;
  open: string;
  wcFloor: string;
  floors: Partial<Record<number, { hall: string; room: string }>>;
  orangeCarpet: string;
  concrete: string;
  orangeCarpetRoom: string;
  sportsFloor: string;
  courtBasketball: string;
  courtBadminton: string;
  courtVolleyball: string;
  spiralStep: string;
  stepEdge: string;
  metal: string;
  greenScreen: string;
  redLocker: string;
  redLockerEdge: string;
  lesson: string;
  accent: string;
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
  chairGrey: string;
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
  curtain: string;
  curtainFold: string;
  greenCurtain: string;
  greenCurtainFold: string;
  coatShelf: string;
  coatShelfInside: string;
  greySofa: string;
  studioFloor: string;
  helmetFloor: string;
  poolCloth: string;
};

/** How far a colour picked in the editor is mixed with white, or it shouts. */
const CUSTOM_COLOUR_LIGHTER = 0.25;
/** How much of the floor's colour is lost in the shadow of a table or a staircase. */
const SHADOW_DARKNESS = 0.16;
/** How much of the blue goes into the floor of a black room that is marked. */
const BLACK_ROOM_MARK = 0.22;

/**
 * Each floor in the colour of its real one: stone downstairs, with an orange
 * carpet in the west, and carpet above. A floor that is not listed is neutral.
 */
export function floorColours(palette: FloorPalette, floor: number): { hall: string; room: string } {
  return palette.floors[floor] ?? { hall: palette.open, room: palette.classroom };
}

/**
 * One tint for WCs and the corridor's own for the areas you walk through.
 * Every other room is the same, so that the blue of your lesson is what stands
 * out. A colour picked by hand in the editor is kept.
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
      return centre && isOnOrangeCarpet(floor, centre) ? palette.orangeCarpet : hall;
    // The lifts stand on stone on every floor.
    case "lift":
      return palette.floors[1]?.room ?? room;
    default:
      return room;
  }
}

/** The rooms with the orange carpet of the hallway outside them. */
const CARPETED_ROOMS = ["1518", "1519", "1520"];

/** The colour of a room as it is in the database. */
export function colourOfRoom(
  palette: FloorPalette,
  floor: number,
  room: { title?: unknown; room_number?: unknown; color?: unknown; geometry?: unknown },
): string {
  if (isBlackRoom(room.title, room.room_number)) return palette.theatre;
  if (isStudio(room.title)) return palette.studioFloor;
  if (floor === 1 && isHelmet(room.title)) return palette.helmetFloor;
  if (isBikeStore(room.title)) return palette.concrete;
  if (isSportsHall(room.title)) return palette.sportsFloor;
  if (CARPETED_ROOMS.includes(String(room.room_number ?? "").trim())) return palette.orangeCarpetRoom;
  const category = roomCategory(
    room.title as string | null,
    room.room_number as string | null,
    room.color as string | null,
  );
  const ring = (room.geometry as { coordinates?: unknown[] } | null)?.coordinates?.[0];
  return roomColour(palette, floor, category, room.color, ringCentre(ring));
}

/**
 * The floor of the room you opened, or that your lesson is in. A pale blue in
 * most, but a black room turned white with it, under everything black that
 * stands there, and the sports hall lost the floor its lines are painted on.
 * The outline marks those well enough.
 */
export function markedColourOfRoom(
  palette: FloorPalette,
  room: { title?: unknown; room_number?: unknown },
): string {
  if (isBlackRoom(room.title, room.room_number)) {
    return mixedColour(palette.theatre, palette.accent, BLACK_ROOM_MARK);
  }
  return isSportsHall(room.title) ? palette.sportsFloor : palette.lesson;
}

/**
 * The floor under the rooms, from the bottom up: its whole outline, stone
 * round the lifts, and the orange carpet in the west of floor 1. The `holes` are
 * where you see down through it. `null` for a floor whose outline is not known.
 */
export function groundPieces(
  palette: FloorPalette,
  floor: number,
  holes: LngLat[][] = [],
): { rings: LngLat[][]; colour: string }[] | null {
  const outline = floorOutline(floor);
  if (!outline) return null;
  const { hall } = floorColours(palette, floor);
  const lifts = liftHall(floor);
  const carpet = orangeCarpet(floor);
  const well = [stairwell(floor)].filter((hole) => hole !== null);
  const inCarpet = holes.filter((hole) => hole.every((corner) => isOnOrangeCarpet(floor, corner)));
  return [
    { rings: withHoles(outline, [...holes, ...well]), colour: hall },
    ...(lifts ? [{ rings: withHoles(lifts, well), colour: palette.floors[1]?.hall ?? hall }] : []),
    ...(carpet ? [{ rings: withHoles(carpet, inCarpet), colour: palette.orangeCarpet }] : []),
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
    // One piece with the pillars at its ends.
    wall: palette.column,
    railing: palette.wall,
    // The paler wood is lost against floor 2's carpet.
    handrail: palette.woodDeep,
    table: palette.table,
    roundTable: palette.table,
    chairWhite: palette.table,
    chairRed: palette.chairRed,
    chairOrange: palette.chairOrange,
    chairYellow: palette.chairYellow,
    chairGrey: palette.chairGrey,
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
    // Black as well, and only just lighter than the wall, or you could not tell them apart.
    door: palette.theatreStep,
    doorFrame: palette.theatreDark,
    doorHandle: palette.theatreStepEdge,
    doorName: palette.table,
    // Like the steps, it is lit as something solid, which makes it as light as the floor beside it.
    floor: palette.theatreStep,
    hallwaySofa: palette.greySofa,
    black: palette.theatreDark,
    desk: palette.theatreStepEdge,
    mixer: palette.theatreMixer,
    screen: palette.theatreScreen,
  };
}

/** How much is left of the lines round the smaller courts, which took over the floor in full colour. */
const EXTRA_LINES = 0.5;

/**
 * The lines on the floor of the sports hall, by the sport they are for. The
 * fainter ones are mixed with the floor, as nothing in a model is see-through.
 */
export function courtColours(palette: FloorPalette): Record<CourtKind, string> {
  const faint = (colour: string) => mixedColour(palette.sportsFloor, colour, EXTRA_LINES);
  return {
    bigBasketball: palette.table,
    smallBasketball: faint(palette.courtBasketball),
    badminton: faint(palette.courtBadminton),
    volleyball: faint(palette.courtVolleyball),
  };
}

/** Yrityskylä and its staircase, by kind. Its floor gets the colour of the room instead when that is known. */
export function spiralColours(
  palette: FloorPalette,
): Record<SpiralKind | SpiralFace["kind"], string> {
  return {
    spiralStep: palette.spiralStep,
    spiralEdge: palette.stepEdge,
    spiralWell: palette.spiralStep,
    upperFloor: floorColours(palette, 1).room,
    upperWall: palette.wall,
    metalRail: palette.metal,
  };
}

/** Studio's green screen and the bar over it, by kind. */
export function studioColours(palette: FloorPalette): Record<StudioKind, string> {
  return { greenScreen: palette.greenScreen, screenBar: palette.metal };
}

/** What is in the hall inside the main entrance, by kind. */
export function entranceColours(
  palette: FloorPalette,
): Record<EntranceKind | EntranceFace["kind"], string> {
  return {
    standingTable: palette.wood,
    tableLeg: palette.woodDeep,
    swingMat: palette.theatreStep,
    swingFrame: palette.redLocker,
    swingSeat: palette.seatRed,
    bench: palette.seatRed,
    benchBack: palette.seatOrange,
    poolTable: palette.woodDeep,
    poolCloth: palette.poolCloth,
    poolPocket: palette.theatreDark,
    coatRack: palette.metal,
    coatHook: palette.theatreStepEdge,
    desk: palette.table,
    deskFoot: palette.theatreMixer,
    glassStand: palette.metal,
    deskTop: palette.table,
    pillar: palette.column,
    redLocker: palette.redLocker,
    redLockerEdge: palette.redLockerEdge,
    windowSill: palette.wall,
    windowPost: palette.column,
    pane: palette.wall,
  };
}

/** What stands in the Helmet library, by kind. */
export function libraryColours(palette: FloorPalette): Record<LibraryKind, string> {
  return {
    shelfFrame: palette.wood,
    shelfInside: palette.theatreDark,
    bookLight: palette.sofa,
    bookGrey: palette.greySofa,
    bookRed: palette.chairRed,
    libraryTable: palette.wood,
    libraryTableLeg: palette.theatreStepEdge,
    libraryWall: palette.wall,
    libraryDoor: palette.table,
    libraryDoorHandle: palette.theatreStepEdge,
    windowSill: palette.wall,
    windowPost: palette.column,
    pane: palette.wall,
    redLocker: palette.redLocker,
    redLockerEdge: palette.redLockerEdge,
    libraryPlatform: palette.theatreStep,
    librarySofa: palette.greySofa,
  };
}

/** The bars round the bike storage, its gates, the pillar at their corner, the bike stands and the bikes. */
export function bikeStoreColours(palette: FloorPalette): Record<BikeStoreKind, string> {
  // Not the white of the pillars upstairs, whose top could not be told from this floor.
  const black = palette.theatreDark;
  return {
    bar: black,
    gate: black,
    gatePost: black,
    barPillar: palette.wall,
    bikeStand: palette.chairRed,
    bikeTyre: black,
    bikeBlack: black,
    bikeBlue: palette.sportsFloor,
    bikeGrey: palette.greySofa,
    bikeOrange: palette.chairOrange,
  };
}

/** What stands in Temenurkka, by kind. */
export function cornerColours(palette: FloorPalette): Record<CornerKind, string> {
  return {
    greySofa: palette.greySofa,
    lightSofa: palette.sofa,
    piano: palette.theatreDark,
    pianoKeys: palette.table,
    guitar: palette.woodDeep,
    screen: palette.theatreDark,
    screenStand: palette.theatreStepEdge,
    doormat: palette.theatreStep,
    pane: palette.wall,
  };
}

/** The staircase down by the studio and the lockers beside it, by kind. */
export function stairsDownColours(
  palette: FloorPalette,
): Record<StairsDownKind | StairsDownFace["kind"], string> {
  return {
    parapet: palette.wall,
    wall: palette.wall,
    stairRail: palette.woodDeep,
    // Stone, as the floor that they start from.
    stairTread: floorColours(palette, 1).hall,
    stairRiser: floorColours(palette, 1).hall,
    stairNosing: palette.stepEdge,
    // Any lighter than the steps, as floor 0 is, and it would not look deeper.
    stairBottom: floorColours(palette, 1).hall,
    redLocker: palette.redLocker,
    redLockerEdge: palette.redLockerEdge,
  };
}

/** What stands in the rooms' open fronts, by kind. */
export function frontColours(palette: FloorPalette): Record<FrontKind, string> {
  return {
    curtain: palette.curtain,
    curtainFold: palette.curtainFold,
    greenCurtain: palette.greenCurtain,
    greenCurtainFold: palette.greenCurtainFold,
    // As the glass round Piazza.
    pane: palette.wall,
    curtainRail: palette.theatreStepEdge,
    frontWall: palette.wall,
  };
}

/** The drawn furniture, the lifts and the main staircase, by kind. */
export function furnitureColours(
  palette: FloorPalette,
  floor: number,
): Record<FloorFurnitureKind, string> {
  return {
    ...piazzaColours(palette, floor),
    // These tables stand in rooms, whose floor is a little darker than the hallway's.
    shadow: mixedColour(floorColours(palette, floor).room, palette.stairShade, SHADOW_DARKNESS),
    shelf: palette.wood,
    bookRed: palette.chairRed,
    bookPlum: palette.seatPlum,
    bookOrange: palette.chairOrange,
    bookYellow: palette.chairYellow,
    cabinet: palette.table,
    worktop: palette.woodDeep,
    fridge: palette.sofa,
    partition: palette.wall,
    toilet: palette.column,
    buffet: palette.table,
    buffetTop: palette.metal,
    plate: palette.column,
    foodGreen: palette.greenCurtain,
    foodRed: palette.chairRed,
    foodOrange: palette.chairOrange,
    foodYellow: palette.chairYellow,
    foodBrown: palette.woodDeep,
    foodWhite: palette.column,
    water: mixedColour(palette.accent, palette.column, 0.55),
    milk: palette.column,
    woodenTable: palette.wood,
    bread: palette.woodDeep,
    butter: palette.chairYellow,
    // As the walls beside them, not white like the pillars round Piazza: Farrukh asked for that.
    pillar: palette.wall,
    coatShelf: palette.coatShelf,
    coatShelfInside: palette.coatShelfInside,
    wallBar: palette.coatShelfInside,
    blackSofa: palette.theatreDark,
    blackSofaSeat: palette.theatreStep,
    liftWall: palette.wall,
    liftDoor: palette.theatreMixer,
    liftSeam: palette.theatreStep,
    liftCabin: palette.sofa,
    step: palette.stairs,
    stepEdge: palette.plinth,
    stairRail: palette.wall,
  };
}
