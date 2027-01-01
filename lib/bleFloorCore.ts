/**
 * Which floor the phone is on.
 *
 * It used to be the floor of the single strongest beacon, so one beacon heard
 * well through a ceiling moved a person a floor up or down. Here every beacon
 * heard has a say, the faint ones too: a floor is told by how many of its
 * beacons are heard and how well, not by its loudest.
 *
 * That still fails where a floor has few beacons and the one above has many.
 * For those places a phone can be taken through the school beforehand and what
 * it hears in each room saved (`RoomPrint`). Later the rooms are compared with
 * what is heard now, and the likest one tells the floor.
 */
import { BeaconObservation } from "./bleTrackingTypes";

/** Faint signals say nothing exact about where you are, but do say which floor. */
export const BLE_FLOOR_RSSI_THRESHOLD = -95;
/** What a beacon that is not heard counts as, a little under the faintest. */
const UNHEARD_RSSI = BLE_FLOOR_RSSI_THRESHOLD - 5;
/** So that a floor with many beacons does not win by number alone. */
const BEACONS_PER_FLOOR = 3;
/** One beacon alone is alike in too many rooms to tell them apart. */
const MIN_BEACONS_FOR_MATCH = 3;
/**
 * How much worse the best room on any other floor must fit before the match is
 * believed. A place nobody recorded resembles rooms on several floors about
 * equally, and is then left to the count.
 */
const CLEAR_MATCH_RATIO = 1.25;

/** What one room sounds like: the average strength of each beacon there. */
export interface RoomPrint {
  roomId: string;
  roomNumber: string;
  floor: string;
  heard: Record<string, number>;
  recordedAt: string;
}

export interface FloorGuess {
  floor: string;
  /** The room it was told from, when it was told from a recorded one. */
  room: RoomPrint | null;
}

export type FloorOf = (beaconId: string) => string | null | undefined;

/** The floor whose three best-heard beacons are together the strongest. */
export function countFloors(
  heard: BeaconObservation[],
  floorOf: FloorOf
): string | null {
  const byFloor = new Map<string, number[]>();
  for (const { id, rssi } of heard) {
    const floor = floorOf(id);
    if (floor == null) continue;
    byFloor.set(floor, [...(byFloor.get(floor) ?? []), rssi]);
  }
  let best: string | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const [floor, strengths] of byFloor) {
    strengths.sort((a, b) => b - a);
    let score = 0;
    for (let i = 0; i < BEACONS_PER_FLOOR; i += 1) {
      score += strengths[i] ?? UNHEARD_RSSI;
    }
    if (score > bestScore) {
      best = floor;
      bestScore = score;
    }
  }
  return best;
}

/**
 * How differently a room sounded when it was recorded, in dB. Phones hear a
 * few dB better or worse than each other, and so does one in a pocket, so a
 * difference that is the same for every beacon does not count.
 */
function mismatch(now: Map<string, number>, print: RoomPrint): number {
  const differences: number[] = [];
  for (const id of new Set([...now.keys(), ...Object.keys(print.heard)])) {
    differences.push(
      (now.get(id) ?? BLE_FLOOR_RSSI_THRESHOLD) -
        (print.heard[id] ?? BLE_FLOOR_RSSI_THRESHOLD)
    );
  }
  const mean = differences.reduce((sum, value) => sum + value, 0) / differences.length;
  return Math.sqrt(
    differences.reduce((sum, value) => sum + (value - mean) ** 2, 0) / differences.length
  );
}

/** The recorded room that sounds most like here, or `null` when unclear. */
export function matchRoom(
  heard: BeaconObservation[],
  prints: RoomPrint[]
): RoomPrint | null {
  if (heard.length < MIN_BEACONS_FOR_MATCH) return null;
  const now = new Map(heard.map(({ id, rssi }) => [id, rssi]));
  const bestOnFloor = new Map<string, { print: RoomPrint; error: number }>();
  for (const print of prints) {
    // Rooms with no beacon in common are compared for nothing.
    if (!Object.keys(print.heard).some((id) => now.has(id))) continue;
    const error = mismatch(now, print);
    const best = bestOnFloor.get(print.floor);
    if (!best || error < best.error) bestOnFloor.set(print.floor, { print, error });
  }
  const [first, second] = [...bestOnFloor.values()].sort((a, b) => a.error - b.error);
  // With rooms from one floor alone there is nothing to tell it from: a few
  // recordings on floor 3 would put everyone who hears those beacons there.
  if (!first || !second) return null;
  return second.error >= first.error * CLEAR_MATCH_RATIO ? first.print : null;
}

export function guessFloor(
  heard: BeaconObservation[],
  floorOf: FloorOf,
  prints: RoomPrint[] = []
): FloorGuess | null {
  const room = prints.length > 0 ? matchRoom(heard, prints) : null;
  if (room) return { floor: room.floor, room };
  const floor = countFloors(heard, floorOf);
  return floor == null ? null : { floor, room: null };
}

/** The average of what was heard while a room was recorded, to 0.1 dB. */
export function averageReadings(
  readings: { id: string; rssi: number }[]
): Record<string, number> {
  const sums = new Map<string, { total: number; count: number }>();
  for (const { id, rssi } of readings) {
    const sum = sums.get(id) ?? { total: 0, count: 0 };
    sums.set(id, { total: sum.total + rssi, count: sum.count + 1 });
  }
  return Object.fromEntries(
    [...sums].map(([id, { total, count }]) => [id, Math.round((total / count) * 10) / 10])
  );
}

/** Rooms recorded on this phone replace the ones the app came with. */
export function mergeRoomPrints(
  shipped: RoomPrint[],
  recorded: RoomPrint[]
): RoomPrint[] {
  const own = new Set(recorded.map((print) => print.roomId));
  return [...shipped.filter((print) => !own.has(print.roomId)), ...recorded];
}

function isRoomPrint(value: unknown): value is RoomPrint {
  if (!value || typeof value !== "object") return false;
  const print = value as Partial<RoomPrint>;
  return (
    typeof print.roomId === "string" &&
    typeof print.roomNumber === "string" &&
    typeof print.floor === "string" &&
    typeof print.recordedAt === "string" &&
    !!print.heard &&
    typeof print.heard === "object" &&
    Object.values(print.heard).every((rssi) => Number.isFinite(rssi))
  );
}

/** Saved recordings, leaving out what is not one. */
export function parseRoomPrints(raw: string | null): RoomPrint[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isRoomPrint) : [];
  } catch {
    return [];
  }
}
