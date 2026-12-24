import AsyncStorage from "@react-native-async-storage/async-storage";
import { mergeRoomPrints, parseRoomPrints, type RoomPrint } from "./bleFloorCore";
import shippedPrints from "./roomPrints.json";

const ROOM_PRINTS_KEY = "ble_room_prints_v1";

/** The recordings the app comes with. Replaced by hand from an export. */
const shipped: RoomPrint[] = parseRoomPrints(JSON.stringify(shippedPrints));
let recorded: RoomPrint[] = [];
let all: RoomPrint[] = shipped;
let loading: Promise<void> | null = null;

/** What the tracker compares with: the shipped ones, and this phone's own. */
export function getRoomPrints(): RoomPrint[] {
  return all;
}

export function loadRoomPrints(): Promise<void> {
  loading ??= AsyncStorage.getItem(ROOM_PRINTS_KEY)
    .then((raw) => {
      recorded = parseRoomPrints(raw);
      all = mergeRoomPrints(shipped, recorded);
    })
    .catch(() => {
      loading = null;
    });
  return loading;
}

async function saveRecorded(next: RoomPrint[]): Promise<void> {
  await AsyncStorage.setItem(ROOM_PRINTS_KEY, JSON.stringify(next));
  recorded = next;
  all = mergeRoomPrints(shipped, recorded);
}

export async function saveRoomRecording(print: RoomPrint): Promise<void> {
  await loadRoomPrints();
  await saveRecorded([...recorded.filter(({ roomId }) => roomId !== print.roomId), print]);
}

export async function removeRoomRecording(roomId: string): Promise<void> {
  await loadRoomPrints();
  await saveRecorded(recorded.filter((print) => print.roomId !== roomId));
}

/** Everything known, as the text that goes into `lib/roomPrints.json`. */
export function exportRoomPrints(): string {
  return JSON.stringify(all);
}
