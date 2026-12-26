/**
 * The change from one floor to another. Going down, the floor you are on lifts
 * away and takes the next one along, as far as the ground. Going up is the same
 * backwards: the next floor comes down on the one you are on, and pushes it under.
 *
 * Whichever floor you are on lies at the height of the ground. The map's own
 * layers cannot leave that, so every floor is a model of the whole floor
 * (`floorModelCore`), and those layers draw one only until it has its model.
 * Floor 1 went back to them after each change at first. To load a megabyte of
 * shapes kept the change waiting, both before it began and once it was over.
 * Those below the one you are on
 * lie as deep under it as in the school, unseen but for where you look down into
 * one. What you see there is a model as well, but in that floor's own place, so
 * that nothing in it shifts beside the floor.
 */

import { STOREY_M } from "./piazzaCore";
import { BASEMENT_M } from "./wellCore";

/** Whether a floor is on top of floor 1, as thick as a storey. */
export const isRaised = (floor: number) => floor > 1;
/** Whether a floor looks right when the map draws it by itself, so that its model can wait. */
export const isOnGround = (floor: number) => floor === 1;
/** From one floor up to a higher one, in metres. */
export function between(low: number, high: number): number {
  let metres = 0;
  for (let floor = low + 1; floor <= high; floor++) metres += isRaised(floor) ? STOREY_M : BASEMENT_M;
  return metres;
}
/** The floor with Piazza's hall, and the one you see down into it from. */
const HALL_FLOOR = 1;
const ABOVE_THE_HALL = 2;
/** The floor you look down from into the sports hall, and the one that is on. */
const OVER_THE_WELLS = 1;
const WELLS_FLOOR = 0;

export type FloorMove = {
  /**
   * `still`: nothing moves.
   * `move`: the two floors are on their way.
   * `land`: the floor has got its model at last, over the flat layers that drew it.
   */
  stage: "still" | "move" | "land";
  from: number;
  to: number;
  /** How far up a floor comes from or goes, in metres. */
  height: number;
  /** Whether the flat layers draw the floor you are on, as long as there is no model of it. */
  flat: boolean;
};

/** The model has to be on the screen before what is under it goes. */
const LAND_MS = 180;
export const RISE_MS = 350;
/** The names and pins come before the end, as the map takes a moment to fade them in. The floor is as good as in its place. */
export const NAMES_AFTER_MS = 0.65 * RISE_MS;
const SOON_MS = 150;
/** Where the floor below has nothing over it, all of a wing of floor 1 went in a blink. */
const FADE_MS = 210;
/** How long a move that starts in the middle of another one takes to get from that to its own way. */
export const BLEND_MS = 160;
/**
 * One movement from start to end: the upper floor only ever gets faster on its way up. Two
 * moves, one for both floors and one for the upper one, stopped for a moment in between.
 */
const RISE_POWER = 1.7;
/** How near to the ground the lower floor starts to slow down, in metres. */
const SETTLE_M = 1.2;
/** The upper floor is gone this much of its way over the lower one: near the end, or nothing would happen after it. */
const GONE_AT = 0.85;
/** How long the map takes from one frame's place to the next. It evens out frames that are late. */
const FRAME_MS = 34;
/** Over floor 0's own floor and steps, and the lines on its court, which showed through. */
export const WELL_UP_M = 0.2;
/** Out of the way of the whole of floor 1, far enough for its walls to go under too. */
const HALL_DOWN_M = 10;

export const resting = (floor: number, hasModel: boolean, height = 0): FloorMove => ({
  stage: "still",
  from: floor,
  to: floor,
  height,
  flat: !hasModel,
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
    const isLateModel = move.stage === "still" && move.flat && hasModel(to);
    return isLateModel ? { ...move, stage: "land" } : move;
  }
  if (!animated || !hasModel(move.to) || !hasModel(to)) return resting(to, hasModel(to), height);
  return { stage: "move", from: move.to, to, height, flat: false };
}

const endsOf = ({ from, to }: FloorMove) => ({ low: Math.min(from, to), high: Math.max(from, to) });

/** How long a stage lasts. The last frame of a move has to be on the screen before it ends. */
export const stageMs = ({ stage }: FloorMove) =>
  stage === "still" ? 0 : stage === "move" ? RISE_MS + FRAME_MS : LAND_MS;

/** From 0, on the upper floor, to 1, on the lower one: where a move starts. */
export const riseStart = ({ from, to }: FloorMove) => (from < to ? 1 : 0);

/** Where it is after `ms`. One that is turned round halfway goes back from there. */
export function riseAfter({ from, to }: FloorMove, start: number, ms: number): number {
  const way = ms / RISE_MS;
  return to < from ? Math.min(start + way, 1) : Math.max(start - way, 0);
}

export const nextStage = (move: FloorMove) => resting(move.to, true, move.height);

/** The floor whose names, pins and outlines are on the map: none in a move, until it is `nearlyThere`. */
export function shownFloor({ stage, to }: FloorMove, nearlyThere = false): number | null {
  return stage !== "move" || nearlyThere ? to : null;
}

/** The floor for the flat layers to draw, or `null` while there are only models. */
export const flatFloor = ({ to, flat }: FloorMove): number | null => (flat ? to : null);

export type ModelLook = {
  /** Metres above the ground. */
  up: number;
  opacity: number;
  /** How long the map takes to get there from how it is now. */
  upMs: number;
  opacityMs: number;
};

/** When the two floors start to part. The lower one has to be there by then, as the upper one starts to go. */
function partingAt(move: FloorMove): number {
  const { low, high } = endsOf(move);
  const gap = between(low, high);
  return ((gap - SETTLE_M) / (gap + move.height)) ** (1 / RISE_POWER);
}

/** How far the two floors of a move are above where they lie while you are on the upper one. */
function risen(move: FloorMove, progress: number): { over: number; under: number } {
  const { low, high } = endsOf(move);
  const gap = between(low, high);
  const over = (gap + move.height) * progress ** RISE_POWER;
  // The lower one goes along up to the ground, and settles there without a jolt.
  const near = Math.max(SETTLE_M - Math.abs(over - gap), 0);
  return { over, under: Math.min(over, gap) - near ** 2 / (4 * SETTLE_M) };
}

/**
 * How high a floor is, in metres above the ground, whether you see it or not. In a move
 * all of them go with one of the two: those from the lower one down with that.
 */
function placeOf(move: FloorMove, floor: number, progress: number): number {
  if (move.stage === "move") {
    const { low, high } = endsOf(move);
    const { over, under } = risen(move, progress);
    if (floor > high) return over + between(high, floor);
    return (floor > low ? over : under) - between(floor, high);
  }
  const { to } = move;
  return floor > to ? between(to, floor) + move.height : 0 - between(floor, to);
}

/**
 * How a floor's model should look. The floors above wait up there, unseen, and those below in
 * their places. `progress` is how far a move has got.
 */
export function modelLook(move: FloorMove, floor: number, progress = riseStart(move)): ModelLook {
  const { stage, to, flat } = move;
  if (stage === "move") {
    const { low, high } = endsOf(move);
    // One that is not in it stays where it will be, or it would be drawn anew for each frame.
    if (floor !== low && floor !== high) {
      const up = placeOf(resting(to, true, move.height), floor, 0);
      return { up, opacity: 0, upMs: FRAME_MS, opacityMs: FRAME_MS };
    }
    const { over, under } = risen(move, progress);
    const away = Math.min((over - under) / (move.height * GONE_AT), 1);
    // On the way up the lower one stays until the other has landed on it.
    const there = to === high ? 1 : Math.min(progress / partingAt(move), 1);
    const opacity = floor === high ? 1 - away : there;
    return { up: placeOf(move, floor, progress), opacity, upMs: FRAME_MS, opacityMs: FRAME_MS };
  }
  const up = placeOf(move, floor, progress);
  if (stage === "land") return { up, opacity: floor === to ? 1 : 0, upMs: 0, opacityMs: SOON_MS };
  if (floor === to) return { up, opacity: flat ? 0 : 1, upMs: 0, opacityMs: SOON_MS };
  return { up, opacity: 0, upMs: 0, opacityMs: FADE_MS };
}

/**
 * How the hall under floor 2 should look, which moves with floor 1. It is there with floor 2,
 * and until the whole of floor 1 has taken its place, or the other way round.
 *
 * It is the same as that part of floor 1, in the same place. Half gone, it kept the map from
 * drawing floor 1 there but showed the land through itself, in holes and stripes. A phone was
 * left like that for good. So it comes and goes at once, and does not stay in that place.
 */
export function hallLook(move: FloorMove, progress = riseStart(move)): ModelLook {
  const { stage, to } = move;
  const place = placeOf(move, HALL_FLOOR, progress);
  if (stage !== "move" && to === HALL_FLOOR) {
    return { up: place - HALL_DOWN_M, opacity: 0, upMs: 0, opacityMs: 0 };
  }
  const { opacity, upMs, opacityMs } = modelLook(move, ABOVE_THE_HALL, progress);
  const { low, high } = endsOf(move);
  const isBetween = stage !== "still" && low === HALL_FLOOR && high === ABOVE_THE_HALL;
  const isThere = isBetween || (stage === "land" && to === ABOVE_THE_HALL);
  return { up: place, opacity: isThere ? 1 : opacity, upMs, opacityMs: isBetween ? 0 : opacityMs };
}

/**
 * How what you see of floor 0 from floor 1 should look: dark, and in floor 0's place.
 * It comes and goes with floor 1, but moves with floor 0.
 */
export function wellLook(move: FloorMove, progress = riseStart(move)): ModelLook {
  const { opacity, upMs, opacityMs } = modelLook(move, OVER_THE_WELLS, progress);
  const up = placeOf(move, WELLS_FLOOR, progress) + BASEMENT_M + WELL_UP_M;
  return { up, opacity, upMs, opacityMs };
}

/**
 * A look on the way from what another move had got to, `ms` after that was left. `isWhole`
 * is for the hall under floor 2, which is there or not, but never in between (`hallLook`).
 */
export function blended(old: ModelLook, look: ModelLook, ms: number, isWhole = false): ModelLook {
  const left = Math.max(1 - ms / BLEND_MS, 0) ** 2;
  const mix = (from: number, to: number) => to + (from - to) * left;
  const up = mix(old.up, look.up);
  if (isWhole) return { ...look, up, opacity: ms < BLEND_MS / 2 ? old.opacity : look.opacity, opacityMs: 0 };
  return { ...look, up, opacity: mix(old.opacity, look.opacity) };
}
