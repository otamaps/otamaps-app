/**
 * The change from one floor to another: going up, the next floor comes down
 * from above, and going down, the one you were on lifts away.
 *
 * The map's own layers cannot leave the ground, so they draw floor 1 and
 * nothing over it. Every floor above is a model of the whole floor
 * (`floorModelCore`) that stands where floor 1 ends. Floor 1 never moves: the
 * hall you see from floor 2 is a model as well, but in floor 1's own place, so
 * that nothing in it shifts on the screen when you change floor.
 */

import { STOREY_M } from "./piazzaCore";

/** Whether a floor stands on top of floor 1, or lies on the ground itself. */
export const isRaised = (floor: number) => floor > 1;
/** The floor with Piazza's hall, and the one you see down into it from. */
const HALL_FLOOR = 1;
const ABOVE_THE_HALL = 2;

export type FloorMove = {
  /**
   * `still`: nothing moves.
   * `cover`: the model of the old floor is there, in place of its flat layers.
   * `move`: the old floor fades out and the new one fades in.
   * `land`: the flat layers are drawing the new floor, under its model.
   */
  stage: "still" | "cover" | "move" | "land";
  from: number;
  to: number;
  /** How far up a floor comes from or goes, in metres. */
  height: number;
  /**
   * Whether the flat layers draw the floor you are on, as they do for floor 1,
   * and for any other as long as there is no model of it.
   */
  flat: boolean;
};

/** How long each stage lasts. A cover has to be on the screen before what is under it goes. */
export const STAGE_MS: Record<Exclude<FloorMove["stage"], "still">, number> = {
  cover: 70,
  move: 450,
  land: 220,
};
const FADE_MS = 260;
const SOON_MS = 150;

export const resting = (floor: number, hasModel: boolean, height = 0): FloorMove => ({
  stage: "still",
  from: floor,
  to: floor,
  height,
  flat: !isRaised(floor) || !hasModel,
});

/**
 * As far up on the screen at every zoom. A fixed number of metres would hardly
 * show from afar, and close up it would come from behind the camera.
 */
export function liftHeight(zoom: number): number {
  return Math.min(Math.max(36 * 2 ** (17.6 - zoom), 2.5), 140);
}

/**
 * On the way to another floor. One asked for while another is still on its way
 * goes on from wherever that has got to. `hasModel` says which floors can
 * move; without a model at both ends, or with `animated` off, the change is
 * made at once.
 */
export function moveTo(
  move: FloorMove,
  to: number,
  height: number,
  hasModel: (floor: number) => boolean,
  animated = true,
): FloorMove {
  if (to === move.to) {
    const isLateModel = move.stage === "still" && move.flat && isRaised(to) && hasModel(to);
    return isLateModel ? { ...move, stage: "land" } : move;
  }
  if (!animated || !hasModel(move.to) || !hasModel(to)) return resting(to, hasModel(to), height);
  if (move.stage === "still") return { ...move, stage: "cover", to, height };
  // Back before anything had moved.
  if (move.stage === "cover" && to === move.from) return { ...resting(to, true), height };
  if (move.stage === "cover") return { ...move, to, height };
  return { stage: "move", from: move.to, to, height, flat: false };
}

export function nextStage(move: FloorMove): FloorMove {
  if (move.stage === "cover") return { ...move, stage: "move", flat: false };
  if (move.stage === "move" && !isRaised(move.to)) return { ...move, stage: "land", flat: true };
  return resting(move.to, true, move.height);
}

/** The floor whose names, pins and outlines are on the map: none while anything moves. */
export function shownFloor({ stage, to }: FloorMove): number | null {
  return stage === "still" || stage === "land" ? to : null;
}

/** The floor for the flat layers to draw, or `null` while there are only models. */
export function flatFloor({ stage, from, to, flat }: FloorMove): number | null {
  if (!flat) return null;
  return stage === "cover" ? from : to;
}

export type ModelLook = {
  /** Metres above the ground. */
  up: number;
  opacity: number;
  /** How long the map takes to get there from how it is now. */
  upMs: number;
  opacityMs: number;
};

/** How a floor's model should look. The floors above wait up there, unseen, and those below in their places. */
export function modelLook({ stage, from, to, height, flat }: FloorMove, floor: number): ModelLook {
  const at = stage === "cover" ? from : to;
  const up = (isRaised(floor) ? STOREY_M : 0) + (floor > at ? height : 0);
  if (stage === "cover") return { up, opacity: floor === from ? 1 : 0, upMs: 0, opacityMs: 0 };
  if (stage === "still") {
    return { up, opacity: floor === to && !flat ? 1 : 0, upMs: 0, opacityMs: SOON_MS };
  }
  // A floor that is uncovered has to be there early on, or the ground shows.
  const uncovered = floor === to && to < from;
  return {
    up,
    opacity: floor === to ? 1 : 0,
    upMs: STAGE_MS.move,
    opacityMs: uncovered ? SOON_MS : FADE_MS,
  };
}

/**
 * How the hall under floor 2 should look. It is there with floor 2, and until
 * the whole of floor 1 has taken its place, or the other way round.
 */
export function hallLook({ stage, from, to, flat }: FloorMove): ModelLook {
  const isBetween = Math.min(from, to) === HALL_FLOOR && Math.max(from, to) === ABOVE_THE_HALL;
  const isThere =
    stage === "still"
      ? to === ABOVE_THE_HALL && !flat
      : isBetween || (stage === "cover" ? from : to) === ABOVE_THE_HALL;
  const opacityMs = stage === "cover" ? 0 : stage === "move" && !isThere ? FADE_MS : SOON_MS;
  return { up: 0, opacity: isThere ? 1 : 0, upMs: 0, opacityMs };
}

/** Web Mercator's metres to a point on the screen at zoom 0, at the school's latitude. */
const METRES_PER_POINT = (40_075_016.7 * Math.cos((60.184 * Math.PI) / 180)) / 512;

/**
 * How far to push a pin up the screen for it to stand `metres` above the
 * ground: the map can lift names and lines, but not circles. Right in the
 * middle of the screen, and a few points out near its edges.
 */
export function pushedUp(metres: number, pitch: number, down = 0): any {
  const points = (zoom: number) =>
    down - (metres * Math.sin((pitch * Math.PI) / 180) * 2 ** zoom) / METRES_PER_POINT;
  if (!metres) return [0, down];
  return [
    "interpolate",
    ["exponential", 2],
    ["zoom"],
    13,
    ["literal", [0, points(13)]],
    21,
    ["literal", [0, points(21)]],
  ];
}
