import { pushRecent } from "@/lib/mapSheetCore";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

const RECENT_KEY = "map.recentRooms";
const FAVOURITES_KEY = "map.favouriteRooms";

type RoomLists = {
  /** Rooms opened lately, newest first, for "Viimeisimmät" in search. */
  recent: string[];
  /** Rooms starred on their card, for "Suosikit" in search. */
  favourites: string[];
  load: () => Promise<void>;
  addRecent: (roomId: string) => void;
  toggleFavourite: (roomId: string) => void;
};

async function readIds(key: string): Promise<string[]> {
  try {
    const parsed = JSON.parse((await AsyncStorage.getItem(key)) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/**
 * The map's own short lists of rooms, kept on the phone only: they are a
 * convenience for this one person and need no account or server.
 */
export const useMapRoomLists = create<RoomLists>((set, get) => ({
  recent: [],
  favourites: [],
  load: async () => {
    const [recent, favourites] = await Promise.all([
      readIds(RECENT_KEY),
      readIds(FAVOURITES_KEY),
    ]);
    set({ recent, favourites });
  },
  addRecent: (roomId) => {
    const recent = pushRecent(get().recent, roomId);
    set({ recent });
    void AsyncStorage.setItem(RECENT_KEY, JSON.stringify(recent)).catch(() => undefined);
  },
  toggleFavourite: (roomId) => {
    const current = get().favourites;
    const favourites = current.includes(roomId)
      ? current.filter((id) => id !== roomId)
      : [roomId, ...current];
    set({ favourites });
    void AsyncStorage.setItem(FAVOURITES_KEY, JSON.stringify(favourites)).catch(
      () => undefined,
    );
  },
}));
