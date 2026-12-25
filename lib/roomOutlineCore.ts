/**
 * Which rooms the map outlines while one outline fades out and the next one
 * fades in. Pure: compiled alone for `yarn test:room-outline`.
 *
 * The map animates a layer's opacity but not what is in it, so an outline that
 * was filtered in and out of one layer popped. There are two layers instead,
 * and a newly opened room goes into the one that is not in use.
 */

export type OutlinedRoom<Geometry = unknown> = {
  id: string;
  geometry: Geometry;
  /** How much higher than the others of its floor the room is. */
  up: number;
};

export type OutlineSlots<Geometry = unknown> = {
  /** The floor these are on, or `null` while the map moves between two. */
  floor: number | null;
  rooms: [OutlinedRoom<Geometry> | null, OutlinedRoom<Geometry> | null];
  /** The slot to show in full. The other one, or both, fade out and keep their room meanwhile. */
  lit: 0 | 1 | null;
  /** The slot that was filled last. */
  last: 0 | 1;
};

export const NO_OUTLINES: OutlineSlots<never> = {
  floor: null,
  rooms: [null, null],
  lit: null,
  last: 1,
};

/** The slots with this room outlined, or none. The same object when nothing changes. */
export function outlineSlots<Geometry>(
  before: OutlineSlots<Geometry>,
  floor: number | null,
  room: OutlinedRoom<Geometry> | null,
): OutlineSlots<Geometry> {
  // Emptied at once on another floor, or an outline would hang in the air as its floor moves off.
  const slots: OutlineSlots<Geometry> =
    before.floor === floor ? before : { floor, rooms: [null, null], lit: null, last: before.last };
  if (!room) return slots.lit === null ? slots : { ...slots, lit: null };

  const place = (slot: 0 | 1): OutlineSlots<Geometry> => {
    const there = slots.rooms[slot];
    const isSame =
      there?.id === room.id && there.geometry === room.geometry && there.up === room.up;
    if (isSame && slots.lit === slot) return slots;
    const rooms: OutlineSlots<Geometry>["rooms"] = [...slots.rooms];
    rooms[slot] = room;
    return { floor, rooms, lit: slot, last: slot };
  };
  // Opened again before it was gone, a room fades back in where it is.
  if (slots.rooms[0]?.id === room.id) return place(0);
  if (slots.rooms[1]?.id === room.id) return place(1);
  return place(slots.last === 0 ? 1 : 0);
}
