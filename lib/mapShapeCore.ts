/**
 * Shapes the indoor map works out from a room's outline. Rooms are a few tens
 * of metres across, so everything is done on a flat plane in metres around
 * the room's first corner and turned back into degrees at the end.
 */

export type LngLat = [number, number];

const METRES_PER_DEGREE = 111_320;
/** Corners closer than this are one corner, drawn twice in the editor. */
const SAME_POINT_M = 0.02;

type Plane = { origin: LngLat; perLng: number };

function toPoints(ring: unknown): { plane: Plane; points: LngLat[] } | null {
  if (!Array.isArray(ring)) return null;
  const corners = ring.filter(
    (corner): corner is LngLat =>
      Array.isArray(corner) && Number.isFinite(corner[0]) && Number.isFinite(corner[1]),
  );
  if (!corners.length) return null;
  const origin = corners[0];
  const perLng = METRES_PER_DEGREE * Math.cos((origin[1] * Math.PI) / 180);
  const points: LngLat[] = [];
  for (const [lng, lat] of corners) {
    const point: LngLat = [
      (lng - origin[0]) * perLng,
      (lat - origin[1]) * METRES_PER_DEGREE,
    ];
    const last = points[points.length - 1];
    if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < SAME_POINT_M) continue;
    points.push(point);
  }
  // A closed ring repeats its first corner at the end.
  const last = points[points.length - 1];
  if (points.length > 1 && Math.hypot(last[0], last[1]) < SAME_POINT_M) points.pop();
  return { plane: { origin, perLng }, points };
}

function toLngLat({ origin, perLng }: Plane, [x, y]: LngLat): LngLat {
  return [origin[0] + x / perLng, origin[1] + y / METRES_PER_DEGREE];
}

function signedArea(points: LngLat[]): number {
  return (
    points.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = points[(i + 1) % points.length];
      return sum + x * nextY - nextX * y;
    }, 0) / 2
  );
}

/**
 * The middle of a room, by area. Averaging the corners instead pulls the
 * point towards whichever wall was drawn with the most of them.
 */
export function ringCentre(ring: unknown): LngLat | null {
  const shape = toPoints(ring);
  if (!shape) return null;
  const { plane, points } = shape;
  const area = signedArea(points);
  if (Math.abs(area) < 0.01) {
    const sum = points.reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
    return toLngLat(plane, [sum[0] / points.length, sum[1] / points.length]);
  }
  let cx = 0;
  let cy = 0;
  points.forEach(([x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    const cross = x * nextY - nextX * y;
    cx += (x + nextX) * cross;
    cy += (y + nextY) * cross;
  });
  return toLngLat(plane, [cx / (6 * area), cy / (6 * area)]);
}

export type LabelShift = "up" | "down" | "none";

/**
 * Which way a room's label steps aside for the faces standing near it, as
 * seen on the screen. The map is drawn with south up, so a face to the south
 * of the label is above it and sends it down.
 */
export function labelShift(
  label: LngLat,
  faces: LngLat[],
  withinM: number,
): LabelShift {
  const perLng = METRES_PER_DEGREE * Math.cos((label[1] * Math.PI) / 180);
  let nearest: { distance: number; north: number } | null = null;
  for (const [lng, lat] of faces) {
    const north = (lat - label[1]) * METRES_PER_DEGREE;
    const distance = Math.hypot((lng - label[0]) * perLng, north);
    if (distance <= withinM && (!nearest || distance < nearest.distance)) {
      nearest = { distance, north };
    }
  }
  if (!nearest) return "none";
  return nearest.north < -SAME_POINT_M ? "down" : "up";
}

/**
 * The part of a ring that lies inside an `area` with no corner pointing
 * inwards. A shape that comes apart stays joined along the area's edge.
 */
function clippedRing(ring: LngLat[], area: LngLat[]): LngLat[] {
  const turns = signedArea(area) > 0 ? 1 : -1;
  let points = ring;
  area.forEach((from, i) => {
    const to = area[(i + 1) % area.length];
    const depth = ([x, y]: LngLat) =>
      turns * ((to[0] - from[0]) * (y - from[1]) - (to[1] - from[1]) * (x - from[0]));
    // A closed ring repeats its first corner, which leaves an edge of no length.
    points = points.flatMap((point, j) => {
      const before = points[(j + points.length - 1) % points.length];
      const [a, b] = [depth(before), depth(point)];
      const share = a / (a - b);
      const edge: LngLat = [
        before[0] + (point[0] - before[0]) * share,
        before[1] + (point[1] - before[1]) * share,
      ];
      return [...(a >= 0 !== b >= 0 ? [edge] : []), ...(b >= 0 ? [point] : [])];
    });
  });
  return points.length ? [...points, points[0]] : [];
}

/** The part of a polygon that lies inside `area`, or `null` when none of it does. */
export function clippedPolygon(rings: LngLat[][], area: LngLat[]): LngLat[][] | null {
  const [outside, ...holes] = rings.map((ring) => clippedRing(ring, area));
  return outside?.length ? [outside, ...holes.filter((hole) => hole.length)] : null;
}
