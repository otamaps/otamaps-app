/**
 * What stands in the two green hallways of floor 3.
 *
 * 32-käytävä goes east from the lifts, from 3225 to 3238. It is as
 * in the photo that Farrukh sent on 2026-12-25: deep green coat shelves, and a
 * short wall across half of the hallway with wall bars on it. The photo shows one
 * of the shelves, and he told where the other is. It has two standing tables with
 * high stools too, which he had taken out of the map.
 *
 * The photo was measured with the hallway's width and the two pillars, which
 * stand where 3226 and 3227 end, so places are right to about 30 cm.
 *
 * 31-käytävä goes north from the lifts. Farrukh told what is in it: another coat
 * shelf where 3145 and 3144 meet, and where 3142 and the WC meet a wall across
 * 60% of the hallway, with two black sofas in front of it that face each other.
 *
 * Everything in 32-käytävä is in metres from the corner of 3226 beside 3225: along
 * the hallway to the east, and out from the middle of the rooms' wall towards the
 * windows. In 31-käytävä it is along to the north from level with that wall of
 * 3226, and out from the middle of its own rooms' wall.
 */

import type { FloorFurnitureKind, FloorFurniturePart } from "./floorFurnitureCore";
import type { LngLat } from "./mapShapeCore";
import { sofa } from "./piazzaFurnitureCore";
import { type Cutter, cutter, type Place, type Range } from "./wallCutCore";

/** The other end of the wall between the two, across the building. */
const CORNER: LngLat = [24.81935442, 60.18368072];
const TURNED = (9.681 * Math.PI) / 180;
const METRES_PER_DEGREE = 111_320;
const ROOM_DEPTH_M = 12.64;

/** The face of the rooms' wall. */
const ROOMS_M = 0.1;
/**
 * How far out a thing at the windows reaches. That wall is not quite parallel to
 * the rooms': level with it, the shelves nearest the lifts stood 20 cm clear of
 * it. They go a centimetre in, so that no line of floor shows between.
 */
const toWindows = (along: number) => 4.722 - 0.00546 * along + 0.01;
/** As tall as the walls from the editor (`WALL_HEIGHT_M` in `floorModelCore`). */
const WALL_TOP_M = 1.2;

const PILLARS_M = [7.1, 14.32];
const PILLAR_M = 0.5;

/** Level with the wall of 3225 nearer the lifts and with the one between 3226 and 3227. */
const COATS_M = [-7.13, 7.03];
/** Each is two open boxes side by side, on both sides of a board in the middle. */
const COATS_DEPTH_M = 0.95;
const COATS_LENGTH_M = 2.3;
const COATS_TOP_M = 0.95;
const COATS_FRAME_M = 0.12;

/** The short wall, from the windows to the middle of the hallway, and its three wall bars. */
const SHORT_WALL = { along: [14.15, 14.3] as Range, out: [1.75, toWindows(14.2)] as Range };
const BARS = { out: [2.05, 4.35] as Range, count: 3 };
const BARS_TOP_M = 1.05;
const BAR_M = 0.05;
const BAR_OUT_M = 0.12;
const RUNGS = 6;

/** From the rooms' wall of 32-käytävä to that of 31-käytävä, which is west of it. */
const OTHER_WALL_M = -18.87;
/** As `toWindows`, in 31-käytävä. */
const toOtherWindows = (along: number) => 4.467 + 0.0046 * along + 0.01;
/** Level with the wall between 3145 and 3144. */
const OTHER_COATS_M = 25.82;
/** Level with the wall between 3142 and the WC. */
const CROSS_WALL_M = 40.07;
const CROSS_WALL_THICK_M = 0.5;
const CROSS_WALL_SHARE = 0.6;
/**
 * Somebody drew a wall there on the map on the evening of 2026-12-24, 76 cm thick
 * and across more than 80% of the hallway. This is where it is, along from ours:
 * a cutter reaches no further than 40 m from where its place starts.
 */
const DRAWN_WALL = { along: [-0.4, 0.75] as Range, out: [0.3, 4.65] as Range };

const SOFA_M = 2.2;
const SOFA_DEPTH_M = 0.85;
/** Room for the legs of those who sit in them. */
const BETWEEN_SOFAS_M = 1.3;

const place: Place = (along, out): LngLat => {
  const north = ROOM_DEPTH_M + out;
  const [cos, sin] = [Math.cos(TURNED), Math.sin(TURNED)];
  const perLng = METRES_PER_DEGREE * Math.cos((CORNER[1] * Math.PI) / 180);
  return [
    CORNER[0] + (along * cos - north * sin) / perLng,
    CORNER[1] + (along * sin + north * cos) / METRES_PER_DEGREE,
  ];
};

const otherPlace: Place = (along, out) => place(OTHER_WALL_M + out, along);

function block(
  kind: FloorFurnitureKind,
  [x0, x1]: Range,
  [y0, y1]: Range,
  base: number,
  top: number,
  on = place,
): FloorFurniturePart {
  const ring = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => on(x, y));
  return { kind, ring, base, top };
}

const about = (middle: number, size: number): Range => [middle - size / 2, middle + size / 2];

function coatShelf(middle: number, windows: number, on: Place): FloorFurniturePart[] {
  const along = about(middle, COATS_DEPTH_M);
  const out: Range = [windows - COATS_LENGTH_M, windows];
  const [from, to] = [out[0] + COATS_FRAME_M / 2, out[1] - COATS_FRAME_M / 2];
  return [
    block("coatShelfInside", about(middle, 0.06), out, 0, COATS_TOP_M - COATS_FRAME_M, on),
    ...[from, (from + to) / 2, to].map((at) =>
      block("coatShelf", along, about(at, COATS_FRAME_M), 0, COATS_TOP_M - COATS_FRAME_M, on),
    ),
    block("coatShelf", along, out, 0, 0.08, on),
    block("coatShelf", along, out, COATS_TOP_M - COATS_FRAME_M, COATS_TOP_M, on),
  ];
}

function wallBars(): FloorFurniturePart[] {
  const face = SHORT_WALL.along[0];
  const [from, to] = BARS.out;
  const post = (i: number) => from + BAR_M / 2 + ((to - from - BAR_M) * i) / BARS.count;
  return [
    block("partition", SHORT_WALL.along, SHORT_WALL.out, 0, WALL_TOP_M),
    ...Array.from({ length: BARS.count + 1 }, (_, i) =>
      block("wallBar", [face - BAR_OUT_M, face], about(post(i), BAR_M), 0, BARS_TOP_M),
    ),
    ...Array.from({ length: RUNGS }, (_, i) => {
      const top = (BARS_TOP_M * (i + 1)) / RUNGS;
      return block("wallBar", [face - BAR_OUT_M, face - BAR_OUT_M / 2], BARS.out, top - BAR_M, top);
    }),
  ];
}

/** The wall across 31-käytävä and the sofas on its side towards the classrooms. */
function sofaCorner(): FloorFurniturePart[] {
  const windows = toOtherWindows(CROSS_WALL_M);
  const across: Range = [windows - (windows - ROOMS_M) * CROSS_WALL_SHARE, windows];
  const middle = (across[0] + across[1]) / 2;
  const first = CROSS_WALL_M - CROSS_WALL_THICK_M / 2 - SOFA_DEPTH_M / 2;
  const second = first - SOFA_DEPTH_M - BETWEEN_SOFAS_M;
  return [
    block("partition", about(CROSS_WALL_M, CROSS_WALL_THICK_M), across, 0, WALL_TOP_M, otherPlace),
    ...[
      sofa(otherPlace, [first, middle], Math.PI / 2, SOFA_M, SOFA_DEPTH_M),
      sofa(otherPlace, [second, middle], -Math.PI / 2, SOFA_M, SOFA_DEPTH_M),
    ]
      .flat()
      .map(({ part, ring, base, top }): FloorFurniturePart => ({
        // One black for all of it, and its seat could not be told from its back.
        kind: part === "seat" ? "blackSofaSeat" : "blackSofa",
        ring,
        base,
        top,
      })),
  ];
}

/** Takes the wall out that somebody drew where `sofaCorner` has its own. */
export function drawnCrossWall(floor: number | null): Cutter[] {
  const fromOurs: Place = (along, out) => otherPlace(CROSS_WALL_M + along, out);
  return floor === 3 ? [cutter(fromOurs, DRAWN_WALL.along, DRAWN_WALL.out)] : [];
}

export function greenHallway(): FloorFurniturePart[] {
  return [
    ...PILLARS_M.map((at) =>
      block("pillar", about(at, PILLAR_M), [ROOMS_M, ROOMS_M + PILLAR_M], 0, WALL_TOP_M),
    ),
    ...COATS_M.flatMap((at) => coatShelf(at, toWindows(at), place)),
    ...wallBars(),
    ...coatShelf(OTHER_COATS_M, toOtherWindows(OTHER_COATS_M), otherPlace),
    ...sofaCorner(),
  ];
}
