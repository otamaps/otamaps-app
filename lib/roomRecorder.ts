import { averageReadings, type RoomPrint } from "./bleFloorCore";
import { subscribeToBeaconReadings } from "./bleTrackingRuntime";
import { saveRoomRecording } from "./roomPrints";

export const ROOM_RECORDING_MS = 20_000;

/**
 * Listens for `ROOM_RECORDING_MS` and saves what this room sounds like.
 * Resolves to `null`, saving nothing, when no beacon was heard or `signal`
 * was aborted. The tracker has to be scanning already; this only listens in.
 */
export async function recordRoom(
  room: Pick<RoomPrint, "roomId" | "roomNumber" | "floor">,
  signal: AbortSignal
): Promise<RoomPrint | null> {
  const readings: { id: string; rssi: number }[] = [];
  const unsubscribe = subscribeToBeaconReadings((reading) => readings.push(reading));
  try {
    await new Promise((resolve) => setTimeout(resolve, ROOM_RECORDING_MS));
  } finally {
    unsubscribe();
  }
  if (signal.aborted || readings.length === 0) return null;
  const print: RoomPrint = {
    ...room,
    heard: averageReadings(readings),
    recordedAt: new Date().toISOString(),
  };
  await saveRoomRecording(print);
  return print;
}
