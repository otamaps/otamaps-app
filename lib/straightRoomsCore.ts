/**
 * The rooms that were drawn most crooked, made straight: Ruokalinjasto, whose
 * straight buffets gave it away, and the next five by how far their worst side
 * is off (2026-12-26), with 1318, which shares a wall with one of them. The
 * worst was 35 cm.
 *
 * Whatever lies along a side goes with it: the walls, and the corners of the
 * rooms behind them. A wall that only ends there gets longer or shorter.
 *
 * The app moves what it has downloaded, as it does for the sports hall
 * (`withHallInPlace`). Once somebody has moved a room in the editor, its corners
 * are no longer where they are expected, and that room is left alone.
 *
 * Pure: compiled alone for `yarn test:straight-rooms`.
 */

import type { LngLat } from "./mapShapeCore";

type MapItem = { id?: unknown; type?: unknown; floor?: unknown; geometry?: unknown };

/** Metres along the building and across it to the south, as in `floorFurnitureCore`. */
type Spot = [along: number, across: number];
type Move = [from: Spot, to: Spot];

const CORNER: LngLat = [24.818738, 60.18379];
const TURNED = (9.2616 * Math.PI) / 180;
const METRES_PER_DEGREE = 111_320;

/**
 * Each corner of the rooms: where it is in the map data, and where it goes.
 * `walls` is the same for what is round the room, where that was drawn differently.
 */
export const STRAIGHTENED: { id: string; floor: number; corners: Move[]; walls?: Move[] }[] = [
  // Ruokalinjasto. The corner by Piazza stays.
  {
    id: "0451a210-daea-4fbf-a343-c516169ac951",
    floor: 1,
    corners: [
      [[37.3, 5.83], [37.3, 5.83]],
      [[37.2, 12.51], [37.3, 12.48]],
      [[55.09, 12.57], [55, 12.48]],
      [[54.87, 5.6], [55, 5.83]],
    ],
  },
  // 31-käytävä. The wall with the windows stays, as what `greenHallwayCore` has there stands against it.
  {
    id: "363626f2-3217-455a-b849-6f0264def06c",
    floor: 3,
    corners: [
      [[10.87, -49.2], [10.87, -49.2]],
      [[12.24, -49.2], [12.2, -49.2]],
      [[12.17, -44.71], [12.2, -44.7]],
      [[17.13, -44.68], [17.13, -44.68]],
      [[17.2, 0.01], [17.2, 0.01]],
      [[12.87, -0.01], [12.6, 0]],
      [[12.82, -5.69], [12.6, -5.69]],
      [[12.7, -5.73], [12.49, -5.73]],
      [[12.71, -6.66], [12.49, -6.66]],
      [[12.8, -6.77], [12.6, -6.77]],
      [[12.37, -34.99], [12.6, -34.99]],
      [[12.45, -35.04], [12.6, -35.04]],
      [[12.42, -40.58], [12.6, -40.6]],
      [[7, -40.61], [7.01, -40.6]],
      [[7.03, -44.15], [7.01, -44.13]],
      [[10.86, -44.11], [10.87, -44.13]],
    ],
    // The classrooms were drawn one by one, each a few centimetres off from the next.
    walls: [
      [[10.87, -49.2], [10.87, -49.2]],
      [[12.35, -49.29], [12.2, -49.29]],
      [[12.27, -44.82], [12.2, -44.8]],
      [[17.13, -44.68], [17.13, -44.68]],
      [[17.2, 0.01], [17.2, 0.01]],
      [[12.78, 0.17], [12.6, 0.17]],
      [[12.71, -5.62], [12.6, -5.62]],
      [[12.69, -6.79], [12.6, -6.77]],
      [[12.7, -13.94], [12.6, -13.94]],
      [[12.57, -20.81], [12.6, -20.81]],
      [[12.51, -28.27], [12.6, -28.27]],
      [[12.35, -35.08], [12.6, -35.04]],
      [[12.31, -40.49], [12.6, -40.6]],
      [[6.94, -40.52], [7.01, -40.6]],
      [[7.03, -44.15], [7.01, -44.13]],
      [[10.86, -44.11], [10.87, -44.13]],
    ],
  },
  // Helmet.
  {
    id: "c5262829-bd32-4fc2-af6d-fe16f95bd2a1",
    floor: 1,
    corners: [
      [[5.27, -27.51], [5.29, -27.58]],
      [[12.41, -27.66], [12.72, -27.58]],
      [[12.83, -49.26], [12.72, -49.27]],
      [[5.11, -49.27], [5.14, -49.27]],
      [[5.16, -45.03], [5.14, -45]],
      [[0.39, -44.97], [0.39, -45]],
      [[0.39, -30.29], [0.39, -30.27]],
      [[5.31, -30.24], [5.29, -30.27]],
    ],
    // Its eastern wall has a bend that the room itself was drawn without.
    walls: [
      [[5.27, -27.51], [5.29, -27.58]],
      [[12.5, -27.66], [12.72, -27.58]],
      [[12.45, -35.3], [12.72, -35.3]],
      [[12.84, -49.26], [12.72, -49.27]],
      [[5.11, -49.27], [5.14, -49.27]],
      [[5.16, -45.03], [5.14, -45]],
      [[0.39, -44.97], [0.39, -45]],
      [[0.39, -30.29], [0.39, -30.27]],
      [[5.31, -30.24], [5.29, -30.27]],
    ],
  },
  // Temekäytävä.
  {
    id: "736f9c64-482f-4fb1-8805-c0dd848a3482",
    floor: 1,
    corners: [
      [[-28.55, -22.88], [-28.49, -22.87]],
      [[-28.42, -21.07], [-28.49, -20.85]],
      [[-64.87, -20.63], [-64.86, -20.85]],
      [[-64.85, -23.91], [-64.86, -23.91]],
      [[-61.23, -23.91], [-61.25, -23.91]],
      [[-61.28, -22.92], [-61.25, -22.87]],
      [[-57.15, -22.78], [-57.14, -22.87]],
      [[-57.14, -25.16], [-57.14, -25.1]],
      [[-55.23, -25.11], [-55.15, -25.1]],
      [[-55.08, -22.9], [-55.15, -22.87]],
      [[-46.89, -22.88], [-46.85, -22.87]],
      [[-46.82, -25.05], [-46.85, -25.1]],
      [[-44.22, -25.06], [-44.2, -25.1]],
      [[-44.17, -22.78], [-44.2, -22.87]],
    ],
    // The middle of its walls, which its corners were only near to.
    walls: [
      [[-28.56, -22.94], [-28.49, -22.87]],
      [[-28.42, -21.07], [-28.49, -20.85]],
      [[-64.87, -20.63], [-64.86, -20.85]],
      [[-64.87, -24.04], [-64.86, -23.91]],
      [[-61.14, -24.03], [-61.25, -23.91]],
      [[-61.12, -22.89], [-61.25, -22.87]],
      [[-57.22, -22.85], [-57.14, -22.87]],
      [[-57.2, -25.22], [-57.14, -25.1]],
      [[-55.13, -25.17], [-55.15, -25.1]],
      [[-55.08, -22.88], [-55.15, -22.87]],
      [[-46.82, -22.84], [-46.85, -22.87]],
      [[-46.84, -25.05], [-46.85, -25.1]],
      [[-44.23, -25.06], [-44.2, -25.1]],
      [[-44.22, -22.82], [-44.2, -22.87]],
    ],
  },
  // 4265.
  {
    id: "827de43e-956c-4976-9de8-fd7800e0e4bb",
    floor: 4,
    corners: [
      [[31.65, 17.34], [31.61, 17.3]],
      [[31.57, 10.47], [31.61, 10.54]],
      [[45.96, 10.61], [45.99, 10.54]],
      [[46.02, 17.26], [45.99, 17.3]],
    ],
  },
  // 1318, which has a wall in common with 1317.
  {
    id: "29c149c2-76b7-4edc-b4b3-be432b2031a8",
    floor: 1,
    corners: [
      [[51.48, -1.97], [51.5, -2.03]],
      [[51.51, -14.18], [51.5, -14.17]],
      [[44.88, -14.09], [44.86, -14.17]],
      [[44.85, -1.88], [44.86, -2.03]],
    ],
  },
  // 1317.
  {
    id: "1e0fc062-8f8b-4f12-9eb4-28767ac7eac0",
    floor: 1,
    corners: [
      [[51.49, -14.17], [51.5, -14.17]],
      [[51.5, -1.96], [51.5, -2.03]],
      [[59.39, -2.21], [59.32, -2.03]],
      [[59.26, -14.26], [59.32, -14.17]],
    ],
  },
];

/** A corner this near to where it was has not been moved in the editor. */
const SAME_M = 0.05;
/** Half of a wall and a little more: what is this near to a side belongs to it. */
const BESIDE_M = 0.3;

const [cos, sin] = [Math.cos(TURNED), Math.sin(TURNED)];
const perLng = METRES_PER_DEGREE * Math.cos((CORNER[1] * Math.PI) / 180);

function spotOf([lng, lat]: LngLat): Spot {
  const [east, north] = [(lng - CORNER[0]) * perLng, (lat - CORNER[1]) * METRES_PER_DEGREE];
  return [east * cos + north * sin, east * sin - north * cos];
}

function movedBy([lng, lat]: LngLat, [along, across]: Spot): LngLat {
  return [
    lng + (along * cos + across * sin) / perLng,
    lat + (along * sin - across * cos) / METRES_PER_DEGREE,
  ];
}

const distance = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** How far a spot goes with the side it is beside, or null if it is beside none. */
function shiftOf(spot: Spot, rooms: Move[][]): Spot | null {
  let nearest = BESIDE_M;
  let shift: Spot | null = null;
  for (const corners of rooms) {
    corners.forEach(([from, fromGoes], i) => {
      const [to, toGoes] = corners[(i + 1) % corners.length];
      const [x, y] = [to[0] - from[0], to[1] - from[1]];
      const share = Math.min(
        1,
        Math.max(0, ((spot[0] - from[0]) * x + (spot[1] - from[1]) * y) / (x * x + y * y)),
      );
      const away = distance(spot, [from[0] + x * share, from[1] + y * share]);
      if (away >= nearest) return;
      nearest = away;
      shift = [0, 1].map(
        (axis) => (fromGoes[axis] - from[axis]) * (1 - share) + (toGoes[axis] - to[axis]) * share,
      ) as Spot;
    });
  }
  return shift;
}

type Shape = { type?: string; coordinates?: LngLat[][] } | null | undefined;

function straightened<T extends MapItem>(item: T, rooms: Move[][]): T {
  const geometry = item.geometry as Shape;
  if (geometry?.type !== "Polygon" || !geometry.coordinates) return item;
  let isMoved = false;
  const coordinates = geometry.coordinates.map((ring) =>
    ring.map((point) => {
      const shift = shiftOf(spotOf(point), rooms);
      if (!shift || (shift[0] === 0 && shift[1] === 0)) return point;
      isMoved = true;
      return movedBy(point, shift);
    }),
  );
  return isMoved ? { ...item, geometry: { ...geometry, coordinates } } : item;
}

export function withStraightRooms<Room extends MapItem, Feature extends MapItem>({
  rooms,
  features,
}: {
  rooms: Room[];
  features: Feature[];
}): { rooms: Room[]; features: Feature[] } {
  const asExpected = STRAIGHTENED.filter(({ id, corners }) => {
    const ring = (rooms.find((room) => room.id === id)?.geometry as Shape)?.coordinates?.[0];
    return (
      ring?.length === corners.length + 1 &&
      corners.every(([from], i) => distance(from, spotOf(ring[i])) < SAME_M)
    );
  });
  if (!asExpected.length) return { rooms, features };
  // All at once: two of them can share a wall.
  const round = (item: MapItem) =>
    asExpected
      .filter(({ floor }) => floor === item.floor)
      .map(({ corners, walls = corners }) => walls);
  return {
    rooms: rooms.map((room) => {
      const own = asExpected.find(({ id }) => id === room.id);
      return straightened(room, own ? [own.corners] : round(room));
    }),
    features: features.map((feature) =>
      feature.type === "wall" ? straightened(feature, round(feature)) : feature,
    ),
  };
}
