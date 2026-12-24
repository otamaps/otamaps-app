import { withAddedRooms } from '@/lib/addedRoomsCore';
import { isSameRows, mayReplaceRows, parseSavedRows, type SavedRows } from '@/lib/offlineCore';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export type Room = {
  id: string;
  room_number: string;
  title: string;
  description: string;
  seats: number;
  type: string;
  equipment: Record<string, unknown> | string[] | null;
  wilma_id: string;
  bookable: boolean;
  image_url: string | null;
  created_at: string;
  schedule: Record<string, unknown> | null;
  status: string;
  floor: number;
  geometry?: {
    type: string;
    coordinates: any[];
  };
};

export type Feature = {
  id: string;
  geometry: {
    type: string;
    coordinates: any[];
  } | null;  // Allow null geometry for safety
  floor: number;
  type: string;
  properties: object;
};

type RoomState = {
  rooms: Room[];
  lastFetched: number | null;
  loading: boolean;
  error: string | null;
  fetchRooms: (force?: boolean) => Promise<void>;
  clearRooms: () => void;
};

type FeatureState = {
  features: Feature[];
  lastFetched: number | null;
  loading: boolean;
  error: string | null;
  fetchFeatures: (force?: boolean) => Promise<void>;
  clearFeatures: () => void;
};

/**
 * The map that ships with the app, for a phone that has never reached the
 * server. Refreshed with `yarn update:map-snapshot`. Loaded only when it is
 * needed, as it is large and nearly every launch has a newer copy saved. The
 * zero makes it count as out of date, so the server is still asked.
 */
async function shippedRows<T>(table: 'rooms' | 'features'): Promise<SavedRows<T>> {
  const snapshot = await import('./mapSnapshot.json');
  return { data: snapshot[table] as unknown as T[], timestamp: 0 };
}

const CACHE_KEY = 'room_cache';
const TTL = 10 * 60 * 1000; 

export const useRoomStore = create<RoomState>((set, get) => ({
  rooms: [],
  lastFetched: null,
  loading: false,
  error: null,

  fetchRooms: async (force = false) => {
    const now = Date.now();
    const { lastFetched } = get();

    if (!force && lastFetched && now - lastFetched < TTL) return;

    set({ loading: true, error: null });

    let shown: unknown[] = [];
    try {
      if (!force) {
        // Shown whatever its age, then replaced by the download below. An old
        // map is right about nearly everything; when the server is down, an
        // expired copy used to be thrown away for an empty one.
        const saved = parseSavedRows<Room>(await AsyncStorage.getItem(CACHE_KEY))
          ?? (get().rooms.length === 0 ? await shippedRows<Room>('rooms') : null);
        if (saved) {
          shown = saved.data;
          const fresh = now - saved.timestamp < TTL;
          set({ rooms: withAddedRooms(saved.data), lastFetched: saved.timestamp, loading: !fresh });
          if (fresh) return;
        }
      }

      const { data, error } = await supabase.from('rooms').select('*');
      if (error) throw new Error(error.message);

      if (!mayReplaceRows(get().rooms, data ?? [])) {
        set({ loading: false });
        return;
      }

      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ data, timestamp: now }));
      if (isSameRows(shown, data ?? [])) {
        set({ lastFetched: now, loading: false });
        return;
      }
      set({ rooms: withAddedRooms(data as Room[]), lastFetched: now, loading: false });
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  clearRooms: async () => {
    await AsyncStorage.removeItem(CACHE_KEY);
    set({ rooms: [], lastFetched: null });
  },
}));

const FEATURES_CACHE_KEY = 'features_cache';

export const useFeatureStore = create<FeatureState>((set, get) => ({
  features: [],
  lastFetched: null,
  loading: false,
  error: null,

  fetchFeatures: async (force = false) => {
    const now = Date.now();
    const { lastFetched } = get();

    if (!force && lastFetched && now - lastFetched < TTL) return;

    set({ loading: true, error: null });

    let shown: unknown[] = [];
    try {
      if (!force) {
        const saved = parseSavedRows<Feature>(await AsyncStorage.getItem(FEATURES_CACHE_KEY))
          ?? (get().features.length === 0 ? await shippedRows<Feature>('features') : null);
        if (saved) {
          shown = saved.data;
          const fresh = now - saved.timestamp < TTL;
          set({ features: saved.data, lastFetched: saved.timestamp, loading: !fresh });
          if (fresh) return;
        }
      }

      const { data, error } = await supabase
        .from('features')
        .select('id,geometry,floor,type,properties');
      if (error) throw new Error(error.message);

      if (!mayReplaceRows(get().features, data ?? [])) {
        set({ loading: false });
        return;
      }

      await AsyncStorage.setItem(FEATURES_CACHE_KEY, JSON.stringify({ data, timestamp: now }));
      if (isSameRows(shown, data ?? [])) {
        set({ lastFetched: now, loading: false });
        return;
      }
      set({ features: data, lastFetched: now, loading: false });
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  clearFeatures: async () => {
    await AsyncStorage.removeItem(FEATURES_CACHE_KEY);
    set({ features: [], lastFetched: null });
  },
}));
