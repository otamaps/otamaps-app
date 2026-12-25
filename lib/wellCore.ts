/**
 * What the two places have in common where you look down through floor 1: the
 * sports hall and the staircase by the studio. Their walls start as light as
 * those over them and get darker little by little. Walls that were dark from
 * the top drew a hard line round the opening.
 */

import type { Vec3 } from "./glbCore";

/**
 * How far floor 0 lies below floor 1. About twice the storey that the map puts
 * between two floors: with one, the court of the sports hall looked as if it were
 * on floor 1 itself, and with 5 metres the staircase was far too tall. At 3.6 a
 * step is level with the wall beside it, and the two flicker. All that you see of
 * floor 0 from floor 1 has to lie this deep, as floor 0 is drawn here too, or it
 * would jump when you go down.
 */
export const BASEMENT_M = 3.5;

/** A surface in metres from an anchor. `dark` is how much of its colour is lost at each corner. */
export type WellFace<Kind extends string> = {
  kind: Kind;
  corners: Vec3[];
  dark: number[];
  /** Which way it faces, for the light on it. */
  facing: Vec3;
  /** How solid it is at each corner, if it is not solid everywhere. */
  opacity?: number[];
};

/** A colour runs evenly from corner to corner, so the slow start and end take a few strips. */
const WALL_STRIPS = 8;

/**
 * How far the walls stand back under floor 1. Right under the edge of the
 * opening, the dark behind them showed through as a dotted line.
 */
export const WALL_BACK_M = 0.03;

/** From nothing at the top, 0, to the most at the bottom, 1. */
export function dimmed(most: number, down: number): number {
  return most * down * down * (3 - 2 * down);
}

/** A wall from floor 1 down, facing `middle`. One that stops halfway is as dark there as the others. */
export function wellWall(
  [x0, y0]: number[],
  [x1, y1]: number[],
  middle: number[],
  depth: number,
  most: number,
  until = depth,
): WellFace<"wall">[] {
  const [x, y] = [middle[0] - (x0 + x1) / 2, middle[1] - (y0 + y1) / 2];
  // Straight out from the wall, on the side that the middle is on.
  const length = Math.hypot(x1 - x0, y1 - y0);
  const out = [(y1 - y0) / length, (x0 - x1) / length];
  const side = Math.sign(out[0] * x + out[1] * y);
  const facing: Vec3 = [out[0] * side, out[1] * side, 0];
  return Array.from({ length: WALL_STRIPS }, (_, strip) => {
    const [top, foot] = [strip, strip + 1].map((edge) => (until * edge) / WALL_STRIPS);
    return {
      kind: "wall",
      corners: [
        [x0, y0, -foot],
        [x1, y1, -foot],
        [x1, y1, -top],
        [x0, y0, -top],
      ],
      dark: [foot, foot, top, top].map((down) => dimmed(most, down / depth)),
      facing,
    };
  });
}
