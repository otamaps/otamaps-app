import { withAddedRooms } from '@/lib/addedRoomsCore';
import { mayReplaceRows, parseSavedRows } from '@/lib/offlineCore';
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

    try {
      if (!force) {
        // Shown whatever its age, then replaced by the download below. An old
        // map is right about nearly everything; when the server is down, an
        // expired copy used to be thrown away for an empty one.
        const saved = parseSavedRows<Room>(await AsyncStorage.getItem(CACHE_KEY));
        if (saved) {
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

    try {
      if (!force) {
        const saved = parseSavedRows<Feature>(await AsyncStorage.getItem(FEATURES_CACHE_KEY));
        if (saved) {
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
