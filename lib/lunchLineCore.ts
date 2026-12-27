/**
 * The people in line for lunch, as small low-poly figures: those taking
 * food along both sides of the two buffets in Ruokalinjasto, and the queue for them, which runs along the
 * hallway outside and past Piazza.
 *
 * They are a picture of the queue's level and nothing else: a level always has
 * the same number of them, in the same places. The app never knows how many
 * people are in line, or who, and must not look as if it did.
 *
 * Pure: compiled alone for `yarn test:lunch-line`.
 */

import type { LngLat } from "./mapShapeCore";
import { block } from "./piazzaFurnitureCore";

export type PersonKind =
  | "skin0" | "skin1" | "skin2"
  | "hair0" | "hair1" | "hair2"
  | "shirt0" | "shirt1" | "shirt2" | "shirt3" | "shirt4"
  | "trousers"
  | "backpack";

export type PersonShape = {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
  properties: { kind: PersonKind; base: number; height: number };
};

/** The colours of `PersonKind`: `people` of the map's palette. */
export type PeopleColours = {
  skins: [string, string, string];
  hairs: [string, string, string];
  shirts: [string, string, string, string, string];
  trousers: string;
  backpack: string;
};

/** How many stand in the queue, and along each side of a buffet, from "Olematon" to "Erittäin pitkä". */
const PEOPLE: Record<number, { queue: number; food: number }> = {
  // Nobody waits, but there are people taking food.
  1: { queue: 0, food: 2 },
  2: { queue: 14, food: 5 },
  3: { queue: 28, food: 8 },
  4: { queue: 42, food: 9 },
  5: { queue: 54, food: 9 },
};

const METRES_PER_DEGREE = 111_320;
/** From one person to the next, in the queue and by the food. */
const APART_M = 0.8;
const FOOD_APART_M = 1.15;
/** How far from the end of the area the food lines start. */
const FOOD_FROM_M = 3.3;
/** How far in from the outer wall they run: on both sides of each buffet of `floorFurnitureCore`. */
const FOOD_ACROSS_M = [1.05, 3.25, 4.05, 6.25];

/** Metres from the outer corner by the far end: along the outer wall towards Piazza, and in from it. */
type Spot = [along: number, across: number];
/**
 * The queue, from the way in to the food to its far end. Farrukh drew it on a
 * screenshot on 2026-12-26, and the pillars in the picture gave its place on
 * the map. It passes between the red lockers and Ruokalinjasto, turns at
 * Piazza's corner, and goes on between Piazza and the staircase.
 */
const QUEUE: Spot[] = [
  [1.35, 6.3], [0.9, 7.8], [1.35, 9.6], [3.3, 10.2], [6.2, 10], [9.4, 10], [12.9, 9.9],
  [15.3, 11.1], [15, 15.8], [14.4, 20.4], [14, 25], [13.7, 29.8], [13.9, 33.3], [14.3, 36.9],
];

/**
 * About half as tall as people are, like the tables and walls round them, and
 * nearly as wide as they are, or they are too thin to see. No piece is under
 * 0.02 square metres: the map leaves such a shape out.
 */
const LEGS_TOP_M = 0.36;
const BODY_TOP_M = 0.68;
const HEAD_TOP_M = 0.9;
const HAIR_FROM_M = 0.83;
const HAIR_TOP_M = 0.94;
const HEAD_RADIUS_M = 0.13;
const HAIR_RADIUS_M = 0.145;

/** The same "random" number from 0 to 1 every time, so that nobody moves when the map is drawn again. */
function chance(person: number, what: number): number {
  const value = Math.sin(person * 127.1 + what * 311.7) * 43758.5453;
  return value - Math.floor(value);
}
const pick = (person: number, what: number, count: number) =>
  Math.floor(chance(person, what) * count);

/** The same way with its corners cut, so that the line bends. */
function bent(way: Spot[]): Spot[] {
  const between = (from: Spot, to: Spot, share: number): Spot => [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
  ];
  return [
    way[0],
    ...way.slice(1).flatMap((to, i) => [between(way[i], to, 0.25), between(way[i], to, 0.75)]),
    way[way.length - 1],
  ];
}

type Person = { along: number; across: number; facing: number };

/** `count` people along `way`, each looking at the one before them. */
function peopleAlong(way: Spot[], count: number, apart: number): Person[] {
  const people: Person[] = [];
  let next = 0;
  let walked = 0;
  way.slice(1).forEach((to, i) => {
    const from = way[i];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    while (people.length < count && next <= walked + length) {
      const share = (next - walked) / length;
      people.push({
        along: from[0] + (to[0] - from[0]) * share,
        across: from[1] + (to[1] - from[1]) * share,
        facing: Math.atan2(from[1] - to[1], from[0] - to[0]),
      });
      next += apart;
    }
    walked += length;
  });
  return people;
}

function everyone(level: number, length: number): Person[] {
  const { queue, food } = PEOPLE[level] ?? { queue: 0, food: 0 };
  const foodLines = FOOD_ACROSS_M.flatMap((across) => {
    // They move away from the way in, so the first one is the furthest from it.
    const last = Math.min(FOOD_FROM_M + (food - 1) * FOOD_APART_M, length - 1);
    return peopleAlong(
      [[last, across], [FOOD_FROM_M - 0.1, across]],
      food,
      FOOD_APART_M,
    );
  });
  // Nobody stands quite in line.
  return [...peopleAlong(bent(bent(QUEUE)), queue, APART_M), ...foodLines].map(
    ({ along, across, facing }, i) => ({
      along: along + (chance(i, 1) - 0.5) * 0.18,
      across: across + (chance(i, 2) - 0.5) * 0.18,
      facing: facing + (chance(i, 3) - 0.5) * 0.7,
    }),
  );
}

/**
 * The lines at a queue `level`, placed by the outline `ring` of the area, or
 * nothing without a level. `isLight` leaves out the small pieces, for slow phones.
 */
export function lunchLine(
  ring: LngLat[] | undefined,
  level: number | null | undefined,
  isLight = false,
): PersonShape[] {
  if (!level || !ring || ring.length < 4) return [];

  // Along the outer wall, the southern of the two long sides, and in from it.
  const [origin] = ring;
  const perLng = METRES_PER_DEGREE * Math.cos((origin[1] * Math.PI) / 180);
  const points = ring.map(([lng, lat]) => [
    (lng - origin[0]) * perLng,
    (lat - origin[1]) * METRES_PER_DEGREE,
  ]);
  const sides = points.slice(1).map((to, i) => ({ from: points[i], to }));
  const sizeOf = ({ from, to }: (typeof sides)[number]) =>
    Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [longest] = [...sides]
    .sort((a, b) => sizeOf(b) - sizeOf(a))
    .slice(0, 2)
    .sort((a, b) => a.from[1] + a.to[1] - b.from[1] - b.to[1]);
  // From the eastern end, away from Piazza: the way in is there.
  const [start, end] =
    longest.from[0] >= longest.to[0] ? [longest.from, longest.to] : [longest.to, longest.from];
  const length = sizeOf(longest);
  if (!length) return [];
  const [x, y] = [(end[0] - start[0]) / length, (end[1] - start[1]) / length];
  const depths = points.map(([px, py]) => (px - start[0]) * -y + (py - start[1]) * x);
  const [low, high] = [Math.min(...depths), Math.max(...depths)];
  const inward = high > -low ? 1 : -1;

  const place = (along: number, across: number): LngLat => {
    const [east, north] = [
      start[0] + along * x - across * inward * y,
      start[1] + along * y + across * inward * x,
    ];
    return [origin[0] + east / perLng, origin[1] + north / METRES_PER_DEGREE];
  };

  return everyone(level, length).flatMap(({ along, across, facing }, i) => {
    const [cos, sin] = [Math.cos(facing), Math.sin(facing)];
    /** `ahead` of the middle of the person, and to their `side`. */
    const at = (ahead: number, side: number): [number, number] => [
      along + ahead * cos - side * sin,
      across + ahead * sin + side * cos,
    ];
    const solid = (kind: PersonKind, outline: LngLat[], base: number, height: number): PersonShape => ({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [outline] },
      properties: { kind, base, height },
    });
    const box = (ahead: number, side: number, deep: number, wide: number) =>
      block(place, at(ahead, side), deep, wide, facing);
    /** Six corners: low-poly, and round enough from above. */
    const round = (radius: number) =>
      Array.from({ length: 7 }, (_, corner) => {
        const angle = facing + ((corner % 6) * Math.PI) / 3;
        return place(along + radius * Math.cos(angle), across + radius * Math.sin(angle));
      });

    const shirt = `shirt${pick(i, 4, 5)}` as PersonKind;
    const skin = `skin${pick(i, 5, 3)}` as PersonKind;
    const hair = `hair${pick(i, 6, 3)}` as PersonKind;
    const body = solid(shirt, box(0, 0, 0.24, 0.42), LEGS_TOP_M, BODY_TOP_M);
    const head = solid(skin, round(HEAD_RADIUS_M), BODY_TOP_M, HEAD_TOP_M);
    const top = solid(hair, round(HAIR_RADIUS_M), HAIR_FROM_M, HAIR_TOP_M);
    if (isLight) {
      return [solid("trousers", box(0, 0, 0.2, 0.36), 0, LEGS_TOP_M), body, head, top];
    }
    return [
      solid("trousers", box(0.03, -0.1, 0.18, 0.15), 0, LEGS_TOP_M),
      solid("trousers", box(-0.03, 0.1, 0.18, 0.15), 0, LEGS_TOP_M),
      body,
      ...(chance(i, 7) < 0.45
        ? [solid("backpack", box(-0.19, 0, 0.14, 0.3), LEGS_TOP_M + 0.04, BODY_TOP_M - 0.03)]
        : []),
      head,
      top,
    ];
  });
}

/** Every kind with its colour. */
export function peopleColours(people: PeopleColours): Record<PersonKind, string> {
  return {
    skin0: people.skins[0],
    skin1: people.skins[1],
    skin2: people.skins[2],
    hair0: people.hairs[0],
    hair1: people.hairs[1],
    hair2: people.hairs[2],
    shirt0: people.shirts[0],
    shirt1: people.shirts[1],
    shirt2: people.shirts[2],
    shirt3: people.shirts[3],
    shirt4: people.shirts[4],
    trousers: people.trousers,
    backpack: people.backpack,
  };
}
