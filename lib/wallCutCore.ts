import { clippedPolygon, type LngLat } from "./mapShapeCore";

/**
 * Cuts rectangles out of the walls from the editor, which are one shape each:
 * a doorway, or the part of a wall that has another colour.
 */

export type Range = [number, number];
/** A place on the map from metres along something and out from it. */
export type Place = (along: number, out: number) => LngLat;

const METRES_PER_DEGREE = 111_320;
/** Further than any wall reaches. */
const FAR_M = 40;
/** A wall 20 cm thick and half a centimetre long. */
const LEAST_PIECE_M2 = 0.001;

function squareMetres(ring: LngLat[]): number {
  const [[lng, lat]] = ring;
  const perLng = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  const points = ring.map(([x, y]) => [(x - lng) * perLng, (y - lat) * METRES_PER_DEGREE]);
  const twice = points.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    return sum + x * nextY - nextX * y;
  }, 0);
  return Math.abs(twice) / 2;
}

/**
 * Cutting along an edge that is there already leaves a piece of no width, which
 * would show as a line, or one that is all hole.
 */
function isPiece([ring, ...holes]: LngLat[][]): boolean {
  return holes.reduce((left, hole) => left - squareMetres(hole), squareMetres(ring)) > LEAST_PIECE_M2;
}

export type Cutter = { inside: LngLat[]; round: LngLat[][] };

/** A rectangle, and everything round it in four. */
export function cutter(place: Place, along: Range, out: Range): Cutter {
  const area = ([x0, x1]: Range, [y0, y1]: Range) => [
    place(x0, y0),
    place(x0, y1),
    place(x1, y1),
    place(x1, y0),
  ];
  const far: Range = [-FAR_M, FAR_M];
  return {
    inside: area(along, out),
    round: [
      area([-FAR_M, along[0]], far),
      area([along[1], FAR_M], far),
      area(along, [-FAR_M, out[0]]),
      area(along, [out[1], FAR_M]),
    ],
  };
}

/** What of a wall is inside each of the areas. */
export function cut(wall: LngLat[][], areas: LngLat[][]): LngLat[][][] {
  return areas.flatMap((area) => {
    const inside = clippedPolygon(wall, area);
    return inside && isPiece(inside) ? [inside] : [];
  });
}

/** The walls with a rectangle cut out of them. One that it only touches stays whole, or the cuts would show. */
export function without(walls: LngLat[][][], { inside, round }: Cutter): LngLat[][][] {
  return walls.flatMap((wall) => (cut(wall, [inside]).length ? cut(wall, round) : [wall]));
}
