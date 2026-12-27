import CanteenStatusModal from "@/components/canteen/CanteenStatusModal";
import { OfflineNotice } from "@/components/OfflineNotice";
import FriendProfileSheetContent from "@/components/friends/FriendProfileSheetContent";
import { FriendsSectionHeader, MeRow } from "@/components/friends/MeRow";
import {
  LocalUserLocation,
  useBLELocationReader,
} from "@/components/functions/bleScanner";
import GlobalSearch, { SEARCH_HEIGHT } from "@/components/globalSearch";
import { FloorMoveLayers, useFloorModels, useFloorMove } from "@/components/map/FloorMoveLayers";
import { FloorStepper } from "@/components/map/FloorStepper";
import { RoomOutlines } from "@/components/map/RoomOutlines";
import {
  GlassSurface,
  HAS_LIQUID_GLASS,
} from "@/components/map/GlassSurface";
import { BackgroundLocationRow, InviteFriendsCard, NotSharingRow } from "@/components/map/FriendPrompts";
import { MapGlassPill } from "@/components/map/MapGlassPill";
import { ShapeSource } from "@/components/map/MapSource";
import { FurnitureLayers } from "@/components/map/FurnitureLayers";
import { LunchLineLayers } from "@/components/map/LunchLineLayers";
import {
  PiazzaFlatLayers,
  PiazzaRaisedLayers,
  PiazzaSunkenLayers,
} from "@/components/map/PiazzaLayers";
import {
  CourtLayers,
  RailLayers,
  SportsHallLayers,
  StairsDownLayers,
} from "@/components/map/SunkenLayers";
import { TheatreLayers, UpperFloorLayer } from "@/components/map/TheatreLayers";
import MapBottomSheet, {
  BottomSheetMethods,
} from "@/components/mapBottomSheet";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import FriendModalSheet, {
  FriendModalSheetRef,
} from "@/components/sheets/friendModalSheet";
import RoomModalSheet, {
  RoomModalSheetMethods,
} from "@/components/sheets/roomModalSheet";
import { nativeListColors, sheetPalette } from "@/components/sheets/sheetTheme";
import { DisclosureArrow, Pressable, StateView, useTheme } from "@/components/ui";
import { colors, DEFAULT_USER_COLOR } from "@/constants/theme";
import { BLELocationService } from "@/lib/bleLocationService";
import { getReadableLabelColor } from "@/lib/color";
import { comparePlaced, friendPlace } from "@/lib/friendPresenceCore";
import {
  Friend,
  getFriends,
  getRequests,
  reportFriend,
  handleBlockFriend,
  handleRemoveFriend,
  type PlacedFriend,
} from "@/lib/friendsHandler";
import { getUser } from "@/lib/getUserHandle";
import {
  baseMapLayer,
  isBlackRoom,
  roomCategory,
  roomLabel,
  roomSubtitle,
} from "@/lib/mapRoomStyleCore";
import {
  colourOfRoom,
  floorColours,
  groundPieces,
  markedColourOfRoom,
} from "@/lib/floorColourCore";
import { FURNITURE_HEIGHT_M, isAt, polygonsOf, WALL_HEIGHT_M } from "@/lib/floorModelCore";
import { flatFloor } from "@/lib/floorMoveCore";
import { floorOutline } from "@/lib/floorOutlineCore";
import { isMainStairs } from "@/lib/liftHallCore";
import {
  isPiazza,
  isPiazzaRailing,
  isWoodenStairs,
  piazzaModels,
} from "@/lib/piazzaCore";
import { useNextLesson } from "@/lib/mapNextLesson";
import { useWhileVisible } from "@/lib/useWhileVisible";
import { finnishTime, matchRoomByText } from "@/lib/mapSheetCore";
import { isTransientNetworkError } from "@/lib/networkErrors";
import {
  formatElapsedSince,
  formatReportingWindow,
  getQueueColor,
  getQueueLabel,
  getQueueStatuses,
  QueueStatus,
} from "@/lib/queueService";
import { Room, useFeatureStore, useRoomStore } from "@/lib/roomService";
import { reportHandledError } from "@/lib/sentry";
import { labelShift, ringCentre } from "@/lib/mapShapeCore";
import { entrance } from "@/lib/entranceCore";
import { libraryShapes } from "@/lib/libraryCore";
import { drawnWalls, frontShapes } from "@/lib/roomFrontCore";
import { spiralStairs } from "@/lib/spiralStairsCore";
import { withStraightRooms } from "@/lib/straightRoomsCore";
import { withAddedWalls } from "@/lib/bikeStoreCore";
import { lightShapes } from "@/lib/lightMapCore";
import { useMapAnimated, useMapSettings } from "@/lib/mapSettings";
import { courtShapes, isSportsHall, sportsHall, withHallInPlace } from "@/lib/sportsHallCore";
import { stairsDown } from "@/lib/stairsDownCore";
import { studioShapes } from "@/lib/studioCore";
import { cornerShapes } from "@/lib/temenurkkaCore";
import { theatreShapes } from "@/lib/theatreCore";
import { fetchOwnProfile } from "@/lib/userProfile";
import { getUserPreferences } from "@/lib/userPreferences";
import { without } from "@/lib/wallCutCore";
import { updateWidgetQueue } from "@/lib/widgetData";
import {
  BottomSheetFlatList,
  BottomSheetModalProvider,
  BottomSheetView,
  useScrollEventsHandlersDefault,
  type ScrollEventsHandlersHookType,
} from "@gorhom/bottom-sheet";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Camera,
  CircleLayer,
  FillExtrusionLayer,
  FillLayer,
  Images,
  Light,
  LineLayer,
  type MapState,
  MapView,
  SymbolLayer,
} from "@rnmapbox/maps";
import {
  router,
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BackHandler,
  Platform,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import FriendItem, {
  FRIEND_ROW_SEPARATOR_INSET,
} from "../../components/friendItem";
import FriendListSkeleton from "../../components/FriendItemSkeleton";
import { fonts } from "@/constants/typography";

// Define the shape of our room feature properties
type RoomFeatureProperties = {
  id: string;
  isSelected: boolean;
  /** Your next lesson is here. */
  isLesson: boolean;
  /** How much higher than the others of its floor the room is. */
  up: number;
};

type OnPressEvent = {
  features: Feature[];
  coordinates: { latitude: number; longitude: number };
  point: { x: number; y: number };
};

// type RoomFeature = MapboxFeature & {
//   id: string;
//   properties: RoomFeatureProperties;
// };

type myFeature = {
  id?: string;
  properties?: {
    id?: string;
    [key: string]: any;
  };
  [key: string]: any;
};

// type CustomMapPressEvent = MapPressEvent & {
//   features?: myFeature[];
// };

type RoomWithEquipment = {
  id: string;
  room_number: string;
  title: string;
  seats: number;
  status: string;
  equipment?: {
    floor?: string;
  };
};

const emptyGeoJSON: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

/** The rooms with a pale blue floor: the one you opened, and your next lesson's. */
const IS_MARKED = [
  "any",
  ["==", ["get", "isSelected"], true],
  ["==", ["get", "isLesson"], true],
] as any;
/** How far above a floor its marks lie: over every layer of the floor's model. */
const MARK_M = 0.1;
/** Until the map data is there. */
const NO_PIAZZAS: ReturnType<typeof piazzaModels> = {};

/** Staircases drawn as a tint and a glyph: all but Piazza's and Yrityskylä's, whose steps are drawn. */
const PLAIN_STAIRS = [
  "all",
  ["==", ["get", "type"], "stairs"],
  ["!=", ["get", "isElsewhere"], true],
] as any;
/**
 * How far off the light stands. rnmapbox 10.3.5 turns this distance from
 * degrees into radians on iOS, as if it were an angle, which leaves a light
 * too weak to tell one wall from another. Undone here.
 */
const LIGHT_DISTANCE = Platform.OS === "ios" ? (1.5 * 180) / Math.PI : 1.5;
/**
 * From the south at any hour, and white, which is the map's default. Leave
 * the colour out: rnmapbox 10.3.5 reads every light colour as red on iOS, even
 * white, and the walls turn red with it.
 */
const WALL_LIGHT = {
  anchor: "map" as const,
  position: [LIGHT_DISTANCE, 180, 50],
  intensity: 0.2,
};
/** The camera's tilt: enough to stand the walls up, and still a floor plan. */
const MAP_PITCH = 35;
/** Opening zoom: one end of the school, with the whole of its hall in view. */
const MAP_START_ZOOM = 17.6;
/**
 * The rooms' labels are there only from close by, and fade over the last bit. Further
 * out they covered the rooms, so the map opens without them, as Farrukh asked.
 */
const LABELS_FROM_ZOOM = 18;
const LABELS_WHOLE_ZOOM = 18.3;
/** Zoom when the map flies to a room or a person, with the rooms beside it still in view. */
const FOCUS_ZOOM = 18.5;
/** A face this close to a room's label would cover it. */
const LABEL_CLEARANCE_M = 4;

/**
 * How much of the screen's height each sheet covers when it opens. The map
 * runs on underneath, so the camera aims for the middle of what is left:
 * aimed at the middle of the screen, a room ends up behind its own card.
 */
const COVERED_AT_REST = 0.35;
const COVERED_BY_ROOM_CARD = 0.45;
const COVERED_BY_FRIEND_CARD = 0.42;

/** How long the map must be still before the pills return. */
const PILLS_REAPPEAR_MS = 250;

/** How close the camera must rest to your marker to count as on you. */
const CENTERED_WITHIN_M = 5;

const canteenIn = (statuses: Awaited<ReturnType<typeof getQueueStatuses>>) =>
  statuses.find(({ slug }) => slug === "ruokalinjasto") ?? null;

/** Ground distance between two [lng, lat] points; flat-earth is plenty at this scale. */
function metersBetween(a: [number, number], b: [number, number]): number {
  const toRad = Math.PI / 180;
  const x = (b[0] - a[0]) * toRad * Math.cos(((a[1] + b[1]) / 2) * toRad);
  const y = (b[1] - a[1]) * toRad;
  return Math.hypot(x, y) * 6_371_000;
}

/**
 * The queue pill's whole text: the level while reporting is open — "Jono ·
 * Lyhyt" — and the reporting hours when it is not, since there is no queue
 * to report on then.
 */
function queuePillLabel(status: QueueStatus): string {
  if (!status.reporting_open)
    return `Linjasto ${formatReportingWindow(status)}`;
  return status.status_level == null
    ? "Jono · ei tietoa"
    : `Jono · ${getQueueLabel(status.status_level)}`;
}

/**
 * The sheet's default scroll handling, plus a copy of the list's offset into
 * `offset` for something outside it to read. Named as a hook because the sheet
 * calls it as one.
 */
const scrollOffsetHook = (
  offset: SharedValue<number>,
): ScrollEventsHandlersHookType =>
  function useScrollOffset(ref, contentOffsetY) {
    const defaults = useScrollEventsHandlersDefault(ref, contentOffsetY);
    return {
      ...defaults,
      handleOnScroll: (event, context) => {
        "worklet";
        offset.value = event.contentOffset.y;
        defaults.handleOnScroll?.(event, context);
      },
    };
  };

/** Whether two readings would draw the same marker and debug line. */
function sameLocation(a: LocalUserLocation | null, b: LocalUserLocation | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.coordinates?.[0] === b.coordinates?.[0] &&
    a.coordinates?.[1] === b.coordinates?.[1] &&
    a.floor === b.floor &&
    a.radius === b.radius &&
    a.currentRoom === b.currentRoom &&
    a.beacons.length === b.beacons.length
  );
}

/** The middle of a room's outline, where its pin and the camera go. */
function roomCentroid(room: Room): [number, number] | null {
  return ringCentre(room.geometry?.coordinates?.[0]);
}

export default function HomeScreen() {
  const isDark = useColorScheme() === "dark";
  const { height: windowHeight } = useWindowDimensions();
  const { top: safeTop } = useSafeAreaInsets();
  const theme = useTheme();
  const mapPalette = theme.map;
  const sheetColors = sheetPalette(isDark);
  const listColors = nativeListColors(isDark);
  const accentColor = isDark ? colors.accentDark : colors.accent;
  const mapTilerKey = process.env.EXPO_PUBLIC_MAPTILER_KEY?.trim();

  // MapTiler's hosted styles ship POI labels (shops, schools, etc.) turned on.
  // Fetch the style JSON and switch those layers off client-side instead of
  // editing the hosted style, since "place" (city/town) labels should stay.
  const [mapStyleJSON, setMapStyleJSON] = useState<string | undefined>(
    undefined,
  );

  useEffect(() => {
    if (!mapTilerKey) {
      setMapStyleJSON(undefined);
      return;
    }

    let cancelled = false;
    const styleUrl = `https://api.maptiler.com/maps/${
      isDark ? "basic-v2-dark" : "basic-v2"
    }/style.json?key=${encodeURIComponent(mapTilerKey)}`;

    fetch(styleUrl)
      .then((res) => {
        if (!res.ok)
          throw new Error(`MapTiler style request failed: ${res.status}`);
        return res.json();
      })
      .then((style) => {
        if (cancelled) return;
        style.layers = (style.layers ?? []).map((layer: any) =>
          baseMapLayer(layer, mapPalette),
        );
        setMapStyleJSON(JSON.stringify(style));
      })
      .catch((error) => {
        console.error("Failed to load MapTiler style:", error);
      });

    return () => {
      cancelled = true;
    };
  }, [isDark, mapPalette, mapTilerKey]);

  const [geoData, setGeoData] = useState(null);
  const friendModalRef = useRef<FriendModalSheetRef>(null);
  const mapBottomSheetRef = useRef<BottomSheetMethods>(null);
  const roomModalRef = useRef<RoomModalSheetMethods>(null);

  // Read every two seconds below, not subscribed to: the tracker announces
  // every Bluetooth signal, and this whole screen was redrawn for each.
  const getCurrentLocation = useBLELocationReader();

  // const [friends, setFriends] = useState([
  //   {
  //     name: "Faru Yusupov",
  //     id: "1",
  //     status: "at school" as const,
  //     lastSeen: new Date().toISOString(), // Now (will show as 'Just now' if within 30s)
  //     location: [24.81851, 60.18394] as [number, number],
  //   },
  //   {
  //     name: "Toivo Kallio",
  //     id: "2",
  //     status: "at school" as const,
  //     lastSeen: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), // 2 hours ago
  //     location: [24.81856, 60.18399] as [number, number],
  //   },
  //   {
  //     name: "Wilmer von Harpe",
  //     id: "3",
  //     status: "at school" as const,
  //     lastSeen: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(), // 4 hours ago
  //     location: [24.81847, 60.18389] as [number, number],
  //   },
  //   {
  //     name: "Maximilian Bergström",
  //     id: "4",
  //     status: "at school" as const,
  //     lastSeen: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(),
  //     location: [24.81844, 60.18384] as [number, number],
  //   },
  // ]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  // The clock the friends' ages are counted from. Moved on with every
  // refresh, so a position goes stale on screen even with no connection.
  const [now, setNow] = useState(() => new Date());
  const [selectedFloor, setSelectedFloor] = useState<number>(1);
  const zoomRef = useRef(MAP_START_ZOOM);
  const followCamera = useCallback(({ properties }: MapState) => {
    zoomRef.current = properties.zoom;
  }, []);
  const [isDebugMode, setIsDebugMode] = useState(false);
  const [localUserLocation, setLocalUserLocation] =
    useState<LocalUserLocation | null>(null);
  const [queueStatus, setQueueStatus] = useState<QueueStatus | null>(null);

  // The row above the sheet — your next lesson and the queue on the left, the
  // floors on the right — rides just above the sheet's top edge, so it tracks
  // the sheet continuously rather than only at its resting height.
  const sheetPosition = useSharedValue(0);
  const sheetIndex = useSharedValue(1);
  // How far the friends list is scrolled, so a swipe down on the sheet can tell
  // whether it is the list scrolling back up or the sheet being collapsed.
  const friendsScrollOffset = useSharedValue(0);
  const friendsScrollHandlers = useMemo(
    () => scrollOffsetHook(friendsScrollOffset),
    [friendsScrollOffset],
  );
  const pillRowHeight = useSharedValue(30);
  const pillRowStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetPosition.value - pillRowHeight.value - 12 }],
  }));
  // Past this point the row has no room left, so its controls hide — through
  // `visible`, never an animated opacity on the row: that would stop their
  // glass drawing (see `GlassSurface`). Hidden, they take no taps either.
  const [pillsTappable, setPillsTappable] = useState(true);
  useAnimatedReaction(
    () => sheetIndex.value < 1.6,
    (tappable, previous) => {
      if (tappable !== previous) scheduleOnRN(setPillsTappable, tappable);
    },
  );

  const nextLesson = useNextLesson();
  const [canteenVisible, setCanteenVisible] = useState(false);

  // Camera state for dynamic positioning
  const [cameraConfig, setCameraConfig] = useState({
    centerCoordinate: [24.818510511790645, 60.18394233125424] as [
      number,
      number,
    ],
    zoomLevel: MAP_START_ZOOM,
    animationDuration: 1000,
    animationMode: "flyTo" as "flyTo" | "moveTo",
    covered: COVERED_AT_REST,
  });
  const cameraMoves = useRef(0);
  // Read when the camera is told to move, as a prop that changed by itself
  // would send it back to where it was last told to go.
  const isAnimated = useMapAnimated();
  const isAnimatedRef = useRef(isAnimated);
  useEffect(() => {
    isAnimatedRef.current = isAnimated;
  }, [isAnimated]);
  // Whether the map has been moved, by hand or by opening something, since it
  // appeared. From then on it no longer goes to you by itself.
  const mapTouched = useRef(false);
  const moveCamera = useCallback(
    (
      centerCoordinate: [number, number],
      zoomLevel: number,
      duration: number,
      covered?: number,
    ) => {
      // React Native only passes on props that changed, so asking for the
      // same place twice, having panned away in between, would do nothing.
      // A millisecond more or less each time makes every move a new one.
      mapTouched.current = true;
      cameraMoves.current += 1;
      const animationDuration = duration + (cameraMoves.current % 2);
      setCameraConfig((current) => ({
        centerCoordinate,
        zoomLevel,
        animationDuration,
        animationMode: isAnimatedRef.current ? "flyTo" : "moveTo",
        covered: covered ?? current.covered,
      }));
    },
    [],
  );
  const cameraPadding = useMemo(
    () => ({
      paddingTop: safeTop + SEARCH_HEIGHT,
      paddingLeft: 0,
      paddingRight: 0,
      paddingBottom: Math.round(windowHeight * cameraConfig.covered),
    }),
    [cameraConfig.covered, safeTop, windowHeight],
  );

  const currentLocation = useMemo(() => {
    return BLELocationService.getCurrentLocation();
  }, []);

  // Your own name and colour for the "Minä" row heading the friends list.
  // Read straight from the database, as the Me tab does: UserContext is only
  // filled in once the profile has been edited, so it is empty on most launches.
  const [me, setMe] = useState<{
    name: string;
    color: string;
    code: string | null;
  } | null>(null);
  // Whether friends can see you; `null` until known, when nothing is said.
  const [sharing, setSharing] = useState<boolean | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const user = await getUser();
        if (!user) return;
        const [data, preferences] = await Promise.all([
          fetchOwnProfile(user.id).catch(() => null),
          getUserPreferences().catch(() => null),
        ]);
        if (!active) return;
        setMe({
          name: data?.name || user.user_metadata?.full_name || "?",
          color: data?.color || user.user_metadata?.color || DEFAULT_USER_COLOR,
          code: data?.code ?? null,
        });
        setSharing(preferences?.friend_location_enabled ?? null);
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  // Fetch local user location from BLE scanner. It is `null` when the last one
  // is too old, so the marker, the camera and the "Minä" row all agree.
  const fetchLocalUserLocation = useCallback(async () => {
    try {
      const location = await getCurrentLocation();
      // The tracker hands out a new object each time; keeping the old one
      // when nothing moved saves redrawing the map every two seconds.
      setLocalUserLocation((current) =>
        sameLocation(current, location) ? current : location,
      );
      if (location) {
        if (process.env.EXPO_PUBLIC_DEBUG_BLE === "true")
          console.log("📍 Local user location updated:", location);
      }
    } catch (error) {
      console.error("Error fetching local user location:", error);
    }
  }, [getCurrentLocation]);

  // Update local user location periodically
  useWhileVisible(
    useCallback(() => {
      void fetchLocalUserLocation();
      // Update every 2 seconds (more frequent than Supabase uploads)
      const locationUpdateInterval = setInterval(fetchLocalUserLocation, 2000);
      return () => clearInterval(locationUpdateInterval);
    }, [fetchLocalUserLocation]),
  );

  // The first position heard after opening the map takes it there: your floor,
  // and the rooms around you. Only once, and not if you have already gone
  // somewhere else on the map yourself.
  const hasFoundUserRef = useRef(false);
  useEffect(() => {
    if (hasFoundUserRef.current) return;
    if (localUserLocation?.floor == null) return;
    hasFoundUserRef.current = true;
    if (mapTouched.current) return;
    setSelectedFloor(localUserLocation.floor);
    if (localUserLocation.coordinates) {
      moveCamera(localUserLocation.coordinates, MAP_START_ZOOM, 700, COVERED_AT_REST);
    }
  }, [localUserLocation, moveCamera]);

  const fetchQueueStatus = useCallback(async () => {
    try {
      const canteen = canteenIn(await getQueueStatuses());
      setQueueStatus(canteen);
      // The lunch widget cannot read the queue itself; it shows what the app
      // last saw.
      void updateWidgetQueue(canteen).catch(() => undefined);
    } catch (queueError) {
      console.warn("Unable to refresh queue status:", queueError);
    }
  }, []);

  useWhileVisible(
    useCallback(() => {
      void fetchQueueStatus();
      const queueRefreshInterval = setInterval(fetchQueueStatus, 30_000);
      return () => clearInterval(queueRefreshInterval);
    }, [fetchQueueStatus]),
  );
  const { rooms: storedRooms, fetchRooms } = useRoomStore();
  const {
    features: storedFeatures,
    loading: featuresLoading,
    error: featuresError,
    fetchFeatures,
  } = useFeatureStore();
  const { rooms, features } = useMemo(
    () =>
      withStraightRooms(
        withHallInPlace(storedRooms, withAddedWalls(storedRooms, storedFeatures)),
      ),
    [storedRooms, storedFeatures],
  );
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  // The room is let go only when its card is gone, so its blue stayed on the
  // map with nothing open. It goes as the card starts to close instead.
  const [isRoomCardClosing, setIsRoomCardClosing] = useState(false);
  const markedRoomId = isRoomCardClosing ? null : selectedRoomId;
  const fetchRoomsRef = useRef(fetchRooms);
  const [friendId, setFriendId] = useState("");
  // Every friend with where they are, worked out once here for the pins, the
  // list, the floor badges and the cards, so no two of them can disagree.
  const placedFriends = useMemo(
    () =>
      friends
        .map((friend): PlacedFriend => ({ ...friend, place: friendPlace(friend, rooms, now) }))
        .sort(comparePlaced),
    [friends, rooms, now],
  );
  const selectedFriend = useMemo(
    () => placedFriends.find((friend) => friend.id === friendId) ?? null,
    [friendId, placedFriends],
  );

  const [friendsLoading, setFriendsLoading] = useState(true);

  // Set by a failed load and shown only while the list is empty, so a failed
  // background refresh keeps the friends already on screen. Without it an
  // empty list read "Kavereita ei löytynyt" when the load had in fact failed.
  const [friendsError, setFriendsError] = useState(false);
  // Reported once per run of failures: the 30-second refresh would otherwise
  // send the same outage again and again.
  const friendsFailingRef = useRef(false);

  const refreshFriends = useCallback(async () => {
    setNow(new Date());
    try {
      const refreshedFriends = await getFriends(true);
      setFriends(refreshedFriends);
      setFriendsError(false);
      friendsFailingRef.current = false;
    } catch (error) {
      setFriendsError(true);
      if (!friendsFailingRef.current && !isTransientNetworkError(error)) {
        reportHandledError(error, { area: "friends", operation: "load_friends" });
      }
      friendsFailingRef.current = true;
    }
  }, []);

  const retryFriends = useCallback(() => {
    setFriendsLoading(true);
    void refreshFriends().finally(() => setFriendsLoading(false));
  }, [refreshFriends]);

  useEffect(() => {
    fetchRoomsRef.current = fetchRooms;
  }, [fetchRooms]);

  const fetchFeaturesRef = useRef(fetchFeatures);

  useEffect(() => {
    fetchFeaturesRef.current = fetchFeatures;
  }, [fetchFeatures]);

  useEffect(() => {
    fetchRoomsRef.current();
    fetchFeaturesRef.current();
  }, []);

  // Load debug mode from AsyncStorage
  useEffect(() => {
    AsyncStorage.getItem("isDebugMode").then((value) => {
      if (value !== null) setIsDebugMode(value === "true");
    });
  }, []);

  useWhileVisible(
    useCallback(() => {
      const loadFriends = async () => {
        // Only the very first fetch needs a loading state; later focuses
        // just refresh the already-visible list in place.
        await refreshFriends().finally(() => setFriendsLoading(false));
      };
      const loadRequests = async () => {
        const data = await getRequests();
        setRequests(data);
      };
      void loadFriends();
      // Offline this rejects; the requests already on screen are kept, and
      // the friends list above is what shows the failure.
      void loadRequests().catch(() => undefined);
      const interval = setInterval(() => void refreshFriends(), 30_000);
      return () => clearInterval(interval);
    }, [refreshFriends]),
  );

  const handleAddFriend = () => {
    console.log("[HomeScreen] modal ref is", friendModalRef.current);
    friendModalRef.current?.present();
  };

  // const handleDismiss = () => {
  //   console.log("[HomeScreen] Dismissing modal");
  //   friendModalRef.current?.dismiss();
  // };

  // On mount: try loading from cache
  // useEffect(() => {
  //   (async () => {
  //     const cached = await getCachedGeoJSON();
  //     if (cached) setGeoData(cached);
  //   })();
  // }, []);

  const handleRoomPress = useCallback(
    (roomId: string, options?: { focusMap?: boolean }) => {
      // Find the room to get its floor information
      const room = rooms.find((r) => r.id === roomId);

      // Switch to the room's floor if it's different from current
      if (room && room.floor !== selectedFloor) {
        console.log(
          `🏢 Switching from floor ${selectedFloor} to floor ${room.floor} for room ${room.room_number}`,
        );
        setSelectedFloor(room.floor);
      }
      // Tapped while the last card is on its way out, which may turn back without a word.
      setIsRoomCardClosing(false);

      // Ruokalinjasto is a queue rather than a room: what someone wants on
      // tapping it is how long the line is and what is being served, not the
      // generic room card. Falls through to the room sheet if the queue
      // status has not loaded, so the tap is never a dead end.
      if (queueStatus && roomId === queueStatus.room_id) {
        roomModalRef.current?.close();
        setSelectedRoomId(null);
        setCanteenVisible(true);
      } else if (selectedRoomId !== roomId) {
        // Only update selection state if it's different
        setSelectedRoomId(roomId);
        // Don't open modal immediately, let useEffect handle it
      } else {
        // If already selected, open modal immediately
        mapBottomSheetRef.current?.snapToMin();
        roomModalRef.current?.open(roomId);
      }

      // Center the map on the selected room if requested or if room has geometry
      const centroid = room && options?.focusMap !== false ? roomCentroid(room) : null;
      if (centroid) {
        moveCamera(centroid, FOCUS_ZOOM, 1000, COVERED_BY_ROOM_CARD);
      }
    },
    [rooms, selectedRoomId, selectedFloor, queueStatus, moveCamera],
  );

  // A lesson tapped on the Wilma tab hands off its room as free text (Wilma
  // doesn't share a room id with the map's own room records), so it's
  // resolved to a room here once the room list is loaded.
  const { roomQuery, friend: friendParam } = useLocalSearchParams<{
    roomQuery?: string;
    friend?: string;
  }>();
  useEffect(() => {
    if (!roomQuery || !rooms.length) return;
    const match = matchRoomByText(rooms, roomQuery);
    if (match) handleRoomPress(match.id, { focusMap: true });
    router.setParams({ roomQuery: "" });
  }, [roomQuery, rooms, handleRoomPress]);

  // Handle opening modal when room selection changes
  useEffect(() => {
    if (selectedRoomId) {
      mapBottomSheetRef.current?.snapToMin();
      roomModalRef.current?.open(selectedRoomId);
    }
  }, [selectedRoomId]);

  // The room of the next lesson, for its pill and its colour on the map. Wilma names it as free text, so it is matched to a map room.
  const lessonRoom = useMemo(
    () => (nextLesson ? matchRoomByText(rooms, nextLesson.lesson.room) : null),
    [nextLesson, rooms],
  );
  const lessonPillLabel = nextLesson
    ? [
        lessonRoom?.room_number?.trim() ||
          lessonRoom?.title?.trim() ||
          nextLesson.lesson.room ||
          nextLesson.lesson.code ||
          nextLesson.lesson.title,
        nextLesson.when === "now"
          ? `${finnishTime(nextLesson.lesson.end)} asti`
          : finnishTime(nextLesson.lesson.start),
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  // Counted down only once it is time to start thinking of going.
  const lessonCountdown =
    nextLesson?.when === "next" && nextLesson.minutes <= 60
      ? `${nextLesson.minutes} min`
      : null;

  // Friends who have a place on the map: where their phone was heard, or the
  // middle of the room their timetable names.
  const friendPins = useMemo(() => {
    const roomById = new Map(rooms.map((room) => [room.id, room]));
    return placedFriends.flatMap((friend) => {
      const { place } = friend;
      if (place.kind === "unknown" || place.floor === null) return [];
      const room = place.roomId ? roomById.get(place.roomId) : undefined;
      const coordinates =
        (place.kind === "lesson" ? null : friend.location) ??
        (room ? roomCentroid(room) : null);
      return coordinates
        ? [{ friend, kind: place.kind, floor: Number(place.floor), coordinates }]
        : [];
    });
  }, [placedFriends, rooms]);

  // Whether to look for friends above or below the floor on show.
  const friendsAbove = friendPins.some(({ floor }) => floor > selectedFloor);
  const friendsBelow = friendPins.some(({ floor }) => floor < selectedFloor);

  const handleFriendOpen = useCallback((friendId: string) => {
    setFriendId(friendId);
    friendModalRef.current?.present();
    mapBottomSheetRef.current?.snapToMin();
  }, []);

  // Opens a friend's card and takes the map to them, from the friends list
  // or from a search result alike.
  const focusFriend = useCallback(
    (friend: Friend) => {
      handleFriendOpen(friend.id);
      const pin = friendPins.find((candidate) => candidate.friend.id === friend.id);
      if (!pin) return;
      setSelectedFloor(pin.floor);
      moveCamera(pin.coordinates, FOCUS_ZOOM, 1000, COVERED_BY_FRIEND_CARD);
    },
    [handleFriendOpen, friendPins, moveCamera],
  );

  // A friend handed over by the Kaverit tab, once the list here has them.
  useEffect(() => {
    if (!friendParam) return;
    const friend = friends.find((candidate) => candidate.id === friendParam);
    if (!friend) return;
    focusFriend(friend);
    router.setParams({ friend: "" });
  }, [friendParam, friends, focusFriend]);

  // Re-pressing the already-focused "Kartta" tab normally does nothing here,
  // so it's repurposed as a one-tap way to step back: collapse the friend
  // sheet from its tall snap point, then close it back to the friends list,
  // and otherwise reset the main sheet to its default height.
  const navigation = useNavigation();
  useEffect(() => {
    // expo-router's native tabs emit this purely as a notification — the tab
    // switch (a no-op here, since this tab is already selected) has already
    // been dispatched, and the event carries no working `preventDefault`.
    const unsubscribe = navigation.addListener("tabPress" as never, () => {
      if (!navigation.isFocused()) return;

      const friendSheetIndex =
        friendModalRef.current?.getCurrentSnapIndex() ?? -1;
      if (friendSheetIndex >= 0) {
        if (friendSheetIndex === 2) {
          friendModalRef.current?.snapToMid();
        } else {
          friendModalRef.current?.close();
          mapBottomSheetRef.current?.snapToMid();
        }
        return;
      }

      const mainSheetIndex =
        mapBottomSheetRef.current?.getCurrentSnapIndex() ?? 1;
      if (mainSheetIndex !== 1) {
        mapBottomSheetRef.current?.snapToMid();
      }
    });
    return unsubscribe;
  }, [navigation]);

  const handlePress = (e: { point: { x: number; y: number } }) => {
    console.log("Map pressed", e.point);
  };

  // Create a ref for the map
  const mapRef = useRef<MapView>(null);

  // Define a type for our room with geometry
  type RoomWithGeometry = Room & {
    geometry: Polygon | MultiPolygon;
    color?: string; // Add color property to room type
  };

  // Room properties type for GeoJSON features
  type RoomProperties = {
    id: string;
    roomNumber: string;
    title: string;
    isSelected: boolean;
    color: string;
    rgba: string;
  };

  // Create GeoJSON features from rooms with geometry
  const roomsWithGeometry = useMemo(
    () =>
      rooms.filter((room): room is RoomWithGeometry => Boolean(room?.geometry)),
    [rooms],
  );

  /** The lighter map for slow phones. `undefined` until the choice has been read. */
  const isLight = useMapSettings()?.isLight;
  const piazzas = useMemo(() => {
    // Without the features it is half drawn, and then a model of that is made.
    if (!features.length || isLight === undefined) return NO_PIAZZAS;
    const models = piazzaModels(roomsWithGeometry, features);
    if (!isLight) return models;
    return Object.fromEntries(
      Object.entries(models).map(([floor, model]) => [
        floor,
        model && { ...model, raised: lightShapes(model.raised) },
      ]),
    ) as typeof models;
  }, [roomsWithGeometry, features, isLight]);

  const sports = useMemo(
    () => sportsHall(roomsWithGeometry, features),
    [roomsWithGeometry, features],
  );

  // Each floor is a model, which floats in and out. `flat` is the one that the
  // flat layers draw, until it has its model, and `shown` the floor whose names
  // and pins are on the map: none while it changes.
  const floorFiles = useFloorModels(
    roomsWithGeometry,
    features,
    piazzas,
    mapPalette,
    selectedFloor,
  );
  const { move, shown } = useFloorMove(selectedFloor, floorFiles, zoomRef);
  const flat = flatFloor(move);
  const piazza = flat === null ? undefined : piazzas[flat];
  /** The sports hall, on the floor where you look down into it. */
  const openHall = sports?.floor === flat ? sports : null;
  const courts = useMemo(() => courtShapes(flat, roomsWithGeometry), [flat, roomsWithGeometry]);
  /** Yrityskylä with its staircase, which are drawn on floor 1. */
  const winding = useMemo(
    () => spiralStairs(1, roomsWithGeometry, features),
    [roomsWithGeometry, features],
  );
  const openWinding = flat === 1 ? winding : null;
  /** The same on the floor whose names are on the map. */
  const spiral = shown === 1 ? winding : null;
  /** The staircase down by the studio, which only floor 1 has an opening for. */
  const down = useMemo(() => stairsDown(1, roomsWithGeometry, features), [roomsWithGeometry, features]);
  const openStairs = flat === 1 ? down : null;
  /** What stands inside the main entrance, on floor 1. */
  const hallway = useMemo(() => entrance(1, roomsWithGeometry), [roomsWithGeometry]);
  const theatre = useMemo(() => {
    if (isLight === undefined) return [];
    const shapes = [
      ...theatreShapes(flat, roomsWithGeometry, undefined, isLight),
      ...frontShapes(flat, roomsWithGeometry),
      ...(openWinding?.shapes ?? []),
      ...(openStairs?.shapes ?? []),
      ...studioShapes(flat, roomsWithGeometry, openStairs?.hole),
      ...cornerShapes(flat, roomsWithGeometry),
      ...(flat === 1 ? (hallway?.shapes ?? []) : []),
      ...libraryShapes(flat, roomsWithGeometry),
    ];
    return isLight ? lightShapes(shapes) : shapes;
  }, [flat, roomsWithGeometry, openWinding, openStairs, hallway, isLight]);
  /** Whether that floor is a model, over which the flat layers do not show. */
  const isModel = shown !== null && !move.flat;

  // Filter rooms with geometry by the floor on the map
  const filteredRoomsWithGeometry = useMemo(
    () => roomsWithGeometry.filter((room) => room.floor === shown),
    [roomsWithGeometry, shown],
  );

  const { hall: hallColour } = floorColours(mapPalette, flat ?? 1);
  /** Of Yrityskylä's floor, which is higher up than the flat ones below. */
  const upperFloorColour = useMemo(() => {
    const room = roomsWithGeometry.find(({ id }) => id === winding?.roomId);
    if (!room) return mapPalette.classroom;
    return markedRoomId === room.id || lessonRoom?.id === room.id
      ? markedColourOfRoom(mapPalette, room)
      : colourOfRoom(mapPalette, 1, room);
  }, [roomsWithGeometry, winding, markedRoomId, lessonRoom, mapPalette]);

  const roomsGeoJSON = useMemo(() => {
    if (flat === null) return emptyGeoJSON;
    const features = roomsWithGeometry.flatMap((room) => {
      // Piazza's own layers draw it.
      if (room.floor !== flat || (piazza && isPiazza(room.title))) return [];
      const isMarked = markedRoomId === room.id || lessonRoom?.id === room.id;
      return [
        {
          type: "Feature",
          // The men's WC reaches 5 cm in over the hall, and showed there as a light line.
          geometry: openHall
            ? {
                type: "MultiPolygon",
                coordinates: without(polygonsOf(room.geometry), openHall.opening),
              }
            : room.geometry,
          properties: {
            fill: isMarked
              ? markedColourOfRoom(mapPalette, room)
              : colourOfRoom(mapPalette, flat, room),
          },
        },
      ];
    });

    return {
      type: "FeatureCollection",
      features,
    } as any; // Type assertion to fix the TypeScript error with rnmapbox/maps
  }, [
    roomsWithGeometry,
    flat,
    markedRoomId,
    lessonRoom,
    mapPalette,
    piazza,
    openHall,
  ]);

  // The rooms of the floor you are on, to tap and to outline, wherever it stands.
  const shownRoomsGeoJSON = useMemo(
    () =>
      ({
        type: "FeatureCollection",
        features: filteredRoomsWithGeometry.map((room) => {
          const deck = shown !== null && isPiazza(room.title) ? piazzas[shown]?.deck : null;
          return {
            type: "Feature",
            geometry: deck ? { type: "Polygon", coordinates: [deck] } : room.geometry,
            properties: {
              id: room.id,
              isSelected: markedRoomId === room.id,
              isLesson: lessonRoom?.id === room.id,
              up: spiral?.roomId === room.id ? spiral.up : 0,
            } satisfies RoomFeatureProperties,
          };
        }),
      }) as any,
    [filteredRoomsWithGeometry, shown, piazzas, markedRoomId, lessonRoom, spiral],
  );

  /** The rooms to colour on a floor that is a model. The sports hall keeps its own floor. */
  const markedOnModel = useMemo(() => {
    if (!isModel) return emptyGeoJSON;
    const halls = new Set(filteredRoomsWithGeometry.filter(({ title }) => isSportsHall(title)).map(({ id }) => id));
    const features = shownRoomsGeoJSON.features.filter(
      ({ properties }: { properties: RoomFeatureProperties }) => !halls.has(properties.id),
    );
    return { ...shownRoomsGeoJSON, features };
  }, [isModel, filteredRoomsWithGeometry, shownRoomsGeoJSON]);

  /** The room you opened, for its outline. */
  const outlinedRoom = useMemo(() => {
    const feature = (shownRoomsGeoJSON.features as { geometry: GeoJSON.Geometry; properties: RoomFeatureProperties }[])
      .find(({ properties }) => properties.isSelected);
    return feature
      ? { id: feature.properties.id, geometry: feature.geometry, up: feature.properties.up }
      : null;
  }, [shownRoomsGeoJSON]);
  /** Clear of the walls, which rise as the map zooms in. */
  const outlineHeight = [
    "interpolate",
    ["linear"],
    ["zoom"],
    16,
    MARK_M,
    17.3,
    ["+", WALL_HEIGHT_M + MARK_M, ["get", "up"]],
  ] as any;

  // The slab under the rooms: the floor's outline, corridors and all, or the
  // rooms themselves on a floor whose outline is not known.
  const floorSlabGeoJSON = useMemo(() => {
    const outline = flat === null ? null : floorOutline(flat);
    if (!outline) return roomsGeoJSON;
    return {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Polygon", coordinates: [outline] },
          properties: {},
        },
      ],
    } as GeoJSON.FeatureCollection;
  }, [flat, roomsGeoJSON]);

  // The top of that slab: stone round the lifts, orange carpet in the west of
  // floor 1, and open where Piazza, the sports hall and a staircase go down below it.
  const floorGeoJSON = useMemo(() => {
    const holes = [piazza?.hole, openHall?.hole, openStairs?.hole].filter(
      (hole) => hole !== undefined,
    );
    const pieces = flat === null ? null : groundPieces(mapPalette, flat, holes);
    if (!pieces) return roomsGeoJSON;
    return {
      type: "FeatureCollection",
      features: pieces.map(({ rings, colour }) => ({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: rings },
        properties: { fill: colour },
      })),
    } as GeoJSON.FeatureCollection;
  }, [flat, roomsGeoJSON, mapPalette, piazza, openHall, openStairs]);

  // Labels are points of their own, so that one can step aside when a friend
  // stands in the middle of the room it names.
  const roomLabelsGeoJSON = useMemo(() => {
    const faces = friendPins
      .filter((pin) => pin.floor === shown)
      .map((pin) => pin.coordinates);
    const features = filteredRoomsWithGeometry.flatMap((room) => {
      const category = roomCategory(room.title, room.room_number, room.color);
      const label = roomLabel(room.title, room.room_number, category);
      const deck = shown !== null && isPiazza(room.title) ? piazzas[shown]?.deck : null;
      const centre = deck
        ? ringCentre(deck)
        : spiral?.roomId === room.id
          ? spiral.beside
          : roomCentroid(room);
      if (!label || !centre) return [];
      return [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: centre },
          properties: {
            label,
            subtitle: roomSubtitle(room.title, room.room_number),
            shift: labelShift(centre, faces, LABEL_CLEARANCE_M),
            minor: category === "wc" || category === "lift",
            accent: markedRoomId === room.id || lessonRoom?.id === room.id,
            onBlack: isBlackRoom(room.title, room.room_number),
            up: spiral?.roomId === room.id ? spiral.up : 0,
          },
        },
      ];
    });
    return { type: "FeatureCollection", features } as GeoJSON.FeatureCollection;
  }, [filteredRoomsWithGeometry, friendPins, shown, markedRoomId, lessonRoom, piazzas, spiral]);

  const queueGeoJSON = useMemo(() => {
    if (
      !queueStatus ||
      !queueStatus.reporting_open ||
      queueStatus.floor !== shown
    ) {
      return emptyGeoJSON;
    }
    const room = roomsWithGeometry.find(
      (candidate) => candidate.id === queueStatus.room_id,
    );
    if (!room) return emptyGeoJSON;

    return {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: room.geometry,
          properties: {
            id: queueStatus.area_id,
            color: getQueueColor(queueStatus.status_level),
            label: `Vilkkaus · ${getQueueLabel(queueStatus.status_level)}${
              queueStatus.status_is_stale
                ? ` · ${formatElapsedSince(queueStatus.status_observed_at)}`
                : ""
            }`,
          },
        },
      ],
    } as any;
  }, [queueStatus, roomsWithGeometry, shown]);

  /** Where the people in line stand, while there is a queue to show on this floor. */
  const lunchLine = useMemo(() => {
    const ringOf = (room: RoomWithGeometry | undefined) =>
      room?.geometry.type === "Polygon"
        ? (room.geometry.coordinates[0] as [number, number][])
        : undefined;
    if (!queueStatus?.reporting_open || queueStatus.floor !== shown) return null;
    const room = roomsWithGeometry.find((candidate) => candidate.id === queueStatus.room_id);
    return { outline: ringOf(room), level: queueStatus.status_level };
  }, [queueStatus, roomsWithGeometry, shown]);

  // Filter features by the floor that is drawn flat. "floor-plan" records describe the
  // editor's traced image overlay, not anything in the building: one of them
  // spans the whole campus, and drawing it laid a blue slab over floor 1.
  const filteredFeatures = useMemo(
    () =>
      features.filter(
        (feature) =>
          feature &&
          typeof feature.floor === "number" &&
          feature.floor === flat &&
          feature.type !== "floor-plan",
      ),
    [features, flat],
  );

  // Create GeoJSON for features
  const featuresGeoJSON = useMemo(() => {
    const wallsOf = drawnWalls(flat, roomsWithGeometry, openHall?.opening, isLight);
    const geoFeatures = filteredFeatures
      .filter(
        (feature) =>
          !!feature.geometry?.type && Array.isArray(feature.geometry.coordinates),
      )
      .flatMap((feature) => {
        const properties = {
          ...feature.properties,
          id: feature.id,
          type: feature.type,
          floor: feature.floor,
          // Drawn by layers of its own: Piazza's, where there are any, or
          // those of the staircases that are not flat.
          isElsewhere:
            openWinding?.featureId === feature.id ||
            openStairs?.featureId === feature.id ||
            Boolean(
              piazza &&
                (isWoodenStairs(feature.id) || (piazza.fromAbove && isPiazzaRailing(feature.id))),
            ),
        };
        if (feature.type !== "wall" || feature.geometry?.type !== "Polygon") {
          return [{ type: "Feature", geometry: feature.geometry, properties }];
        }
        // Otasali's are black on its own side only, and some rooms have no wall
        // towards the hallway, so a wall can be in parts.
        return wallsOf(feature.geometry.coordinates as any).map(({ rings, black }) => ({
          type: "Feature",
          geometry: { type: "Polygon", coordinates: rings },
          properties: { ...properties, black },
        }));
      });

    return {
      type: "FeatureCollection",
      features: geoFeatures,
    } as any;
  }, [filteredFeatures, piazza, openHall, openStairs, openWinding, flat, roomsWithGeometry, isLight]);

  // The glyph on a staircase belongs with the names: it is there for the floor
  // you are on, and stands as high.
  const stairIconsGeoJSON = useMemo(
    () =>
      ({
        type: "FeatureCollection",
        features: features
          .filter(
            ({ id, floor, type, geometry }) =>
              floor === shown &&
              type === "stairs" &&
              Boolean(geometry) &&
              spiral?.featureId !== id &&
              down?.featureId !== id &&
              // Floor 0 has the same staircase in 3D, under an id of its own. The glyph hung in the air over it.
              !(shown === 0 && down && isAt(geometry, down.centre)) &&
              !isMainStairs(id) &&
              !(shown !== null && piazzas[shown] && isWoodenStairs(id)),
          )
          .map(({ geometry }) => ({ type: "Feature", geometry, properties: {} })),
      }) as any,
    [features, shown, piazzas, spiral, down],
  );

  // Create GeoJSON for friend locations
  // Spiderfy logic: spread friends at the same coordinates in a circle
  const friendsGeoJSON = useMemo(() => {
    // Group friends by their coordinates (rounded to 5 decimals)
    const groups: Record<string, typeof friendPins> = {};
    for (const pin of friendPins) {
      if (pin.floor !== shown) continue;
      const key = pin.coordinates.map((value) => value.toFixed(5)).join(",");
      const group = groups[key] ?? [];
      group.push(pin);
      groups[key] = group;
    }

    const toFeature = (
      { friend, kind }: (typeof friendPins)[number],
      coordinates: [number, number],
    ) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates },
      properties: {
        id: friend.id,
        kind,
        color: friend.color || DEFAULT_USER_COLOR,
        initial: friend.name.charAt(0).toUpperCase(),
        textColor: getReadableLabelColor(friend.color || DEFAULT_USER_COLOR),
      },
    });

    // For each group, if more than one friend, offset their positions in a circle
    const features: any[] = [];
    const offsetMeters = 2; // how far to offset (meters)
    const metersToDegrees = (meters: number, lat: number) => {
      // Approximate conversion for small distances
      const earthRadius = 6378137;
      const dLat = (meters / earthRadius) * (180 / Math.PI);
      const dLng =
        (meters / (earthRadius * Math.cos((Math.PI * lat) / 180))) *
        (180 / Math.PI);
      return { dLat, dLng };
    };

    for (const group of Object.values(groups)) {
      if (group.length === 1) {
        features.push(toFeature(group[0], group[0].coordinates));
        continue;
      }
      // Spread friends in a circle
      const [lng, lat] = group[0].coordinates;
      const { dLat, dLng } = metersToDegrees(offsetMeters, lat);
      const angleStep = (2 * Math.PI) / group.length;
      group.forEach((pin, idx) => {
        const angle = idx * angleStep;
        features.push(
          toFeature(pin, [lng + Math.cos(angle) * dLng, lat + Math.sin(angle) * dLat]),
        );
      });
    }

    return {
      type: "FeatureCollection",
      features,
    } as any;
  }, [friendPins, shown]);

  // Create GeoJSON for local user location
  const localUserLocationGeoJSON = useMemo(() => {
    if (
      !localUserLocation ||
      !localUserLocation.coordinates ||
      localUserLocation.floor == null ||
      localUserLocation.floor !== shown
    ) {
      return emptyGeoJSON;
    }

    return {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: {
            type: "Point",
            coordinates: localUserLocation.coordinates,
          },
          properties: {
            id: "local-user",
            name: "You",
            isUser: true,
            radius: localUserLocation.radius,
            floor: localUserLocation.floor,
            currentRoom: localUserLocation.currentRoom,
            beaconCount: localUserLocation.beacons.length,
          },
        },
      ],
    } as any;
  }, [localUserLocation, shown]);

  // Handle room press on the map
  const handleRoomFeaturePress = useCallback(
    (e: OnPressEvent) => {
      const feature = e.features?.[0];
      if (feature) {
        const roomId = (feature.properties as RoomFeatureProperties)?.id;
        if (roomId) {
          handleRoomPress(roomId);
        }
      }
    },
    [handleRoomPress],
  );

  // Handle friend press on the map
  const handleFriendFeaturePress = useCallback(
    (e: OnPressEvent) => {
      const feature = e.features?.[0];
      if (feature && feature.properties) {
        const friendId = feature.properties.id;
        if (friendId) {
          handleFriendOpen(String(friendId));
        }
      }
    },
    [handleFriendOpen],
  );

  const recenterOnUser = useCallback(() => {
    if (!localUserLocation?.coordinates) return;
    if (localUserLocation.floor != null) {
      setSelectedFloor(localUserLocation.floor);
    }
    moveCamera(localUserLocation.coordinates, FOCUS_ZOOM, 700, COVERED_AT_REST);
  }, [localUserLocation, moveCamera]);

  // Whether the camera is resting on your marker. Measured where the map
  // settles rather than flagged by `recenterOnUser`, so anything else that
  // moves it — a pan, opening a room — clears it without being told to.
  const [cameraCenter, setCameraCenter] = useState<[number, number] | null>(
    null,
  );
  const userCoordinates = localUserLocation?.coordinates ?? null;
  const isCentered =
    !!cameraCenter &&
    !!userCoordinates &&
    metersBetween(cameraCenter, userCoordinates) < CENTERED_WITHIN_M;

  // The pills step aside while the map is being moved, and come back once it
  // has been still for a moment.
  const [pillsResting, setPillsResting] = useState(true);
  const mapMoving = useRef(false);
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onMapGesture = useCallback(() => {
    mapTouched.current = true;
    if (restTimer.current) clearTimeout(restTimer.current);
    restTimer.current = null;
    if (mapMoving.current) return;
    mapMoving.current = true;
    setPillsResting(false);
  }, []);

  // Idle comes after any glide that follows the finger lifting, so the
  // wait starts once the map has truly stopped.
  const onMapRest = useCallback(() => {
    if (!mapMoving.current) return;
    if (restTimer.current) clearTimeout(restTimer.current);
    restTimer.current = setTimeout(() => {
      restTimer.current = null;
      mapMoving.current = false;
      setPillsResting(true);
    }, PILLS_REAPPEAR_MS);
  }, []);

  useEffect(
    () => () => {
      if (restTimer.current) clearTimeout(restTimer.current);
    },
    [],
  );
  const pillsShown = pillsTappable && pillsResting;

  const handleFloorChange = useCallback((floor: number) => {
    mapTouched.current = true;
    setSelectedFloor(floor);
  }, []);

  // Search lowers the sheet, and raises it again when it closes — unless it
  // closed because something was picked, whose card needs the sheet low.
  // A ref, as the field reports its closing a moment after the pick.
  const cardOpen = useRef(false);
  useEffect(() => {
    cardOpen.current = Boolean(selectedRoomId || friendId || canteenVisible);
  }, [selectedRoomId, friendId, canteenVisible]);
  const handleSearchFocus = useCallback(() => {
    roomModalRef.current?.close();
    friendModalRef.current?.close();
    mapBottomSheetRef.current?.snapToMin();
  }, []);
  const handleSearchBlur = useCallback(() => {
    if (!cardOpen.current) mapBottomSheetRef.current?.snapToMid();
  }, []);

  // Android's back closes what lies over the map before it leaves the tab, as
  // it does in every map app: the card, then a friends list pulled up tall.
  // The search field has a handler of its own. iOS has no back button.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        if (canteenVisible) setCanteenVisible(false);
        else if (friendId) friendModalRef.current?.close();
        else if (selectedRoomId) roomModalRef.current?.close();
        else if (mapBottomSheetRef.current?.getCurrentSnapIndex() === 2) {
          mapBottomSheetRef.current.snapToMid();
        } else return false;
        return true;
      });
      return () => subscription.remove();
    }, [canteenVisible, friendId, selectedRoomId]),
  );

  // A function of whether the search shows it, so its glass can hide itself.
  const recenterButton = (visible: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Keskitä kartta omaan sijaintiin"
      accessibilityState={{ disabled: !userCoordinates, selected: isCentered }}
      disabled={!userCoordinates || !visible}
      onPress={recenterOnUser}
      rippleRadius={SEARCH_HEIGHT / 2}
      // Real glass answers a touch itself; the blur fallback needs a cue.
      style={({ pressed }) => [!HAS_LIQUID_GLASS && pressed && { opacity: 0.6 }]}
    >
      <GlassSurface
        radius={SEARCH_HEIGHT / 2}
        interactive
        visible={visible}
        style={styles.recenterButton}
      >
        {/* Filled while the map is on you, an outline once it isn't — the
            same cue Apple Maps gives with its own location button. */}
        <PlatformSymbol
          ios={isCentered ? "location.fill" : "location"}
          android={isCentered ? "my_location" : "location_searching"}
          size={20}
          tintColor={
            isCentered ? theme.accent : userCoordinates ? theme.textMuted : theme.textFaint
          }
        />
      </GlassSurface>
    </Pressable>
  );

  return (
    <GestureHandlerRootView style={styles.container}>
      <BottomSheetModalProvider>
        <View style={{ flex: 1 }}>
          <StatusBar style={isDark ? "light" : "dark"} />
          <MapView
            ref={mapRef}
            style={styles.map}
            onMapIdle={(state) => {
              followCamera(state);
              const [lng, lat] = state.properties.center;
              setCameraCenter([lng, lat]);
              onMapRest();
            }}
            onCameraChanged={(state) => {
              followCamera(state);
              if (!state.gestures.isGestureActive) return;
              onMapGesture();
              // Drop the filled state as soon as a pan starts, not once it ends.
              if (cameraCenter) setCameraCenter(null);
            }}
            styleJSON={mapStyleJSON}
            compassViewMargins={{ x: 10, y: 40 }}
            pitchEnabled={true}
            scaleBarEnabled={false}
            zoomEnabled={true}
            scrollEnabled={true}
            rotateEnabled={true}
            requestDisallowInterceptTouchEvent={true}
            gestureSettings={{
              doubleTouchToZoomOutEnabled: true,
              pinchPanEnabled: true,
              pinchZoomEnabled: true,
              simultaneousRotateAndPinchZoomEnabled: true,
            }}
          >
            <Images
              images={{
                // The one for light floors: in dark mode they are lit as well.
                stairsIcon: require("../../assets/map/stairs-light.png"),
                lessonRing: require("../../assets/map/lesson-ring.png"),
              }}
            />
            <Camera
              centerCoordinate={cameraConfig.centerCoordinate}
              zoomLevel={cameraConfig.zoomLevel}
              animationDuration={cameraConfig.animationDuration}
              animationMode={cameraConfig.animationMode}
              pitch={MAP_PITCH}
              padding={cameraPadding}
              maxBounds={{
                ne: [24.858, 60.205],
                sw: [24.777, 60.161],
              }}
              heading={180}
              minZoomLevel={13.5}
              maxZoomLevel={21}
              allowUpdates={true}
              followUserLocation={false}
            />
            <Light style={WALL_LIGHT} />
            {/* Every source below stays mounted, empty when there is nothing to
                draw. The map stacks layers in the order they are added, so
                one that came and went would return on top of all the rest:
                the walls over the room labels, say. */}
            {/* The building under its rooms: a floor that shows a little way
                outside them, over the same shape a few points lower on the screen
                as the side of the slab, so it reads as one solid thing. The two
                lines are as wide in metres at every zoom. A blurred shadow
                broke into spikes where the lines met. */}
            <ShapeSource id="floorSlabSource" shape={floorSlabGeoJSON}>
              <LineLayer
                id="building-plinth"
                style={{
                  lineColor: mapPalette.plinth,
                  lineJoin: "round",
                  lineWidth: ["interpolate", ["exponential", 2], ["zoom"], 15, 1.1, 21, 70],
                  lineTranslate: [0, 4],
                  lineTranslateAnchor: "viewport",
                }}
              />
              <LineLayer
                id="building-base"
                style={{
                  lineColor: hallColour,
                  lineJoin: "round",
                  lineWidth: ["interpolate", ["exponential", 2], ["zoom"], 15, 1.1, 21, 70],
                }}
              />
            </ShapeSource>
            <PiazzaSunkenLayers models={piazzas} floor={flat} />
            <SportsHallLayers hall={sports} floor={flat} />
            <StairsDownLayers stairs={down} isOpen={flat === 1} />
            <ShapeSource id="floorSource" shape={floorGeoJSON}>
              <FillLayer
                id="building-floor"
                style={{ fillColor: ["get", "fill"] }}
              />
            </ShapeSource>
            {/* Room floors. Their labels are a separate source further down,
                so the walls drawn in between cannot cover them. */}
            <ShapeSource id="roomsSource" shape={roomsGeoJSON}>
              <FillLayer
                id="room-fill"
                style={{
                  fillColor: ["get", "fill"],
                  fillOpacity: 1,
                }}
              />
              <LineLayer
                id="room-edge"
                style={{
                  lineColor: mapPalette.roomEdge,
                  lineWidth: ["interpolate", ["linear"], ["zoom"], 16, 0.5, 18, 1, 20, 1.5],
                }}
              />
            </ShapeSource>

            <CourtLayers shapes={courts} />
            <PiazzaFlatLayers model={piazza} />

            <ShapeSource id="queueStatusSource" shape={isModel ? emptyGeoJSON : queueGeoJSON}>
              <FillLayer
                id="queue-status-fill"
                style={{
                  fillColor: ["get", "color"],
                  fillOpacity: 0.34,
                  fillOutlineColor: ["get", "color"],
                }}
              />
            </ShapeSource>

            {/* Low walls and furniture. They rise from nothing as the map
                zooms in, so the campus view stays a clean plan. */}
            <ShapeSource id="featuresSource" shape={featuresGeoJSON}>
              <FillLayer
                id="stairs-fill"
                filter={PLAIN_STAIRS}
                style={{ fillColor: mapPalette.stairs }}
              />
              <FillExtrusionLayer
                id="walls-and-furniture"
                filter={[
                  "all",
                  ["in", ["get", "type"], ["literal", ["wall", "furniture"]]],
                  ["!=", ["get", "isElsewhere"], true],
                ]}
                minZoomLevel={15.5}
                // The typings ask for both ends; the map itself stops at 21.
                maxZoomLevel={24}
                style={{
                  fillExtrusionColor: [
                    "case",
                    ["==", ["get", "black"], true],
                    mapPalette.theatreDark,
                    ["==", ["get", "type"], "wall"],
                    mapPalette.wall,
                    mapPalette.furniture,
                  ],
                  fillExtrusionHeight: [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    16,
                    0,
                    17.3,
                    [
                      "match",
                      ["get", "type"],
                      "wall",
                      WALL_HEIGHT_M,
                      FURNITURE_HEIGHT_M,
                    ],
                  ],
                  // Darkens a wall towards its foot, which on one this low
                  // reads as a dirty edge round every room.
                  fillExtrusionVerticalGradient: false,
                }}
              />
            </ShapeSource>

            <PiazzaRaisedLayers model={piazza} />
            <TheatreLayers shapes={theatre} />
            <FurnitureLayers floor={flat} />
            <UpperFloorLayer
              // On the model as well: it is what takes the taps up there, and its colour.
              spiral={openWinding ?? spiral}
              colour={upperFloorColour}
              onPress={handleRoomFeaturePress}
            />
            <RailLayers
              stairs={down}
              spiral={winding}
              hallway={hallway}
              isOpen={flat === 1}
            />

            <FloorMoveLayers files={floorFiles} move={move} />

            {/* The same marks as the flat layers put on a floor that lies on
                the ground, as thin sheets on one that is a model. */}
            <ShapeSource id="raisedMarksSource" shape={markedOnModel}>
              <FillExtrusionLayer
                id="raised-room-marks"
                filter={IS_MARKED}
                minZoomLevel={13}
                maxZoomLevel={24}
                style={{
                  fillExtrusionColor: mapPalette.lesson,
                  fillExtrusionBase: MARK_M,
                  fillExtrusionHeight: MARK_M + 0.01,
                  fillExtrusionVerticalGradient: false,
                }}
              />
            </ShapeSource>
            <ShapeSource id="raisedQueueSource" shape={isModel ? queueGeoJSON : emptyGeoJSON}>
              <FillExtrusionLayer
                id="raised-queue-status"
                minZoomLevel={13}
                maxZoomLevel={24}
                style={{
                  fillExtrusionColor: ["get", "color"],
                  fillExtrusionOpacity: 0.34,
                  fillExtrusionBase: MARK_M,
                  fillExtrusionHeight: MARK_M + 0.02,
                  fillExtrusionVerticalGradient: false,
                }}
              />
            </ShapeSource>
            <LunchLineLayers outline={lunchLine?.outline} level={lunchLine?.level ?? null} />

            {/* What a tap on a room hits: unseen, and moved up the screen with
                the floor. Your next lesson's room and the one you opened are
                outlined along the tops of their walls. */}
            <ShapeSource
              id="shownRoomsSource"
              shape={shownRoomsGeoJSON}
              onPress={handleRoomFeaturePress}
            >
              <FillLayer
                id="room-touch"
                style={{
                  fillColor: "rgba(0,0,0,0)",
                }}
              />
              <LineLayer
                id="room-outlines"
                filter={["==", ["get", "isLesson"], true]}
                style={{
                  lineColor: mapPalette.accent,
                  lineJoin: "round",
                  lineWidth: 2,
                  lineElevationReference: "ground",
                  lineZOffset: outlineHeight,
                }}
              />
            </ShapeSource>
            <RoomOutlines floor={shown} room={outlinedRoom} height={outlineHeight} />

            <ShapeSource id="stairIconsSource" shape={stairIconsGeoJSON}>
              <SymbolLayer
                id="stairs-icons"
                minZoomLevel={16}
                style={{
                  iconImage: "stairsIcon",
                  iconSize: ["interpolate", ["linear"], ["zoom"], 16, 0.12, 18, 0.24, 21, 0.36],
                  iconAllowOverlap: true,
                  iconIgnorePlacement: true,
                  symbolElevationReference: "ground",
                }}
              />
            </ShapeSource>

            {/* A fixed screen size with collision: a room whose label does
                not fit waits for the next zoom level instead of piling on
                top of its neighbours'. */}
            <ShapeSource id="roomLabelsSource" shape={roomLabelsGeoJSON}>
              <SymbolLayer
                id="room-labels"
                minZoomLevel={LABELS_FROM_ZOOM}
                style={{
                  symbolElevationReference: "ground",
                  symbolZOffset: ["get", "up"],
                  textField: ["get", "label"],
                  textFont: ["Noto Sans Bold"],
                  textSize: [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    16.5,
                    ["case", ["get", "minor"], 8, 10],
                    18.5,
                    ["case", ["get", "minor"], 10, 13],
                    21,
                    ["case", ["get", "minor"], 12, 15],
                  ],
                  textMaxWidth: 7,
                  textAnchor: "center",
                  // Clear of a face, whose radius is about two lines of text.
                  textOffset: [
                    "match",
                    ["get", "shift"],
                    "up",
                    ["literal", [0, -2.1]],
                    "down",
                    ["literal", [0, 2.1]],
                    ["literal", [0, 0]],
                  ],
                  textColor: [
                    "case",
                    // Blue on black could not be read.
                    ["get", "onBlack"],
                    mapPalette.labelOnTheatre,
                    ["get", "accent"],
                    mapPalette.accent,
                    ["get", "minor"],
                    mapPalette.labelSecondary,
                    mapPalette.label,
                  ],
                  textHaloColor: [
                    "case",
                    ["get", "onBlack"],
                    mapPalette.theatre,
                    mapPalette.labelHalo,
                  ],
                  textHaloWidth: 1.2,
                  textOpacity: [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    LABELS_FROM_ZOOM,
                    0,
                    LABELS_WHOLE_ZOOM,
                    1,
                  ],
                  // Yours is never the one left out for want of space.
                  symbolSortKey: ["case", ["get", "accent"], 0, ["get", "minor"], 2, 1],
                }}
              />
              <SymbolLayer
                id="room-subtitles"
                filter={[
                  "all",
                  ["!=", ["get", "subtitle"], ""],
                  ["==", ["get", "shift"], "none"],
                ]}
                minZoomLevel={18.8}
                style={{
                  symbolElevationReference: "ground",
                  symbolZOffset: ["get", "up"],
                  textField: ["get", "subtitle"],
                  textFont: ["Noto Sans Regular"],
                  textSize: 10,
                  textAnchor: "top",
                  textOffset: [0, 0.9],
                  textMaxWidth: 8,
                  textColor: [
                    "case",
                    ["get", "onBlack"],
                    mapPalette.labelOnTheatre,
                    mapPalette.labelSecondary,
                  ],
                  textHaloColor: [
                    "case",
                    ["get", "onBlack"],
                    mapPalette.theatre,
                    mapPalette.labelHalo,
                  ],
                  textHaloWidth: 1.2,
                }}
              />
            </ShapeSource>

            <ShapeSource id="queueStatusLabelSource" shape={queueGeoJSON}>
              <SymbolLayer
                id="queue-status-label"
                minZoomLevel={16}
                style={{
                  symbolElevationReference: "ground",
                  textField: ["get", "label"],
                  textFont: ["Noto Sans Bold"],
                  textSize: 13,
                  textAnchor: "center",
                  textColor: mapPalette.label,
                  textHaloColor: mapPalette.labelHalo,
                  textHaloWidth: 1.5,
                }}
              />
            </ShapeSource>

            {/* Friends as Find My draws people: a filled disc in their own
                colour with a white ring and a soft shadow under it. Faded
                when the position is a few minutes old, and with a dashed ring
                in place of the white one where only their timetable puts them. */}
            <ShapeSource
              id="friendsSource"
              shape={friendsGeoJSON}
              onPress={handleFriendFeaturePress}
              cluster={true}
              clusterRadius={40}
              clusterMaxZoomLevel={16}
            >
              <CircleLayer
                id="friend-cluster-circles"
                filter={["has", "point_count"]}
                style={{
                  circleColor: mapPalette.accent,
                  circleRadius: [
                    "step",
                    ["get", "point_count"],
                    14,
                    5,
                    18,
                    10,
                    22,
                  ],
                  circleStrokeColor: mapPalette.pinRing,
                  circleStrokeWidth: 2.5,
                }}
              />
              <SymbolLayer
                id="friend-cluster-count"
                filter={["has", "point_count"]}
                style={{
                  textField: ["get", "point_count"],
                  textFont: ["Noto Sans Bold"],
                  textSize: 14,
                  textColor: "white",
                  textAllowOverlap: true,
                }}
              />
              <CircleLayer
                id="friend-shadows"
                filter={[
                  "all",
                  ["!", ["has", "point_count"]],
                  ["==", ["get", "kind"], "live"],
                ]}
                style={{
                  circleRadius: [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    15,
                    9,
                    18,
                    15,
                    21,
                    18,
                  ],
                  circleColor: mapPalette.pinShadow,
                  circleBlur: 0.6,
                  circleTranslate: [0, 2],
                  circleTranslateAnchor: "viewport",
                }}
              />
              <CircleLayer
                id="friend-circles"
                filter={["!", ["has", "point_count"]]}
                style={{
                  circleRadius: [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    15,
                    7,
                    18,
                    13,
                    21,
                    16,
                  ],
                  circleColor: ["get", "color"],
                  circleOpacity: [
                    "match",
                    ["get", "kind"],
                    "live",
                    1,
                    "recent",
                    0.6,
                    1,
                  ],
                  circleStrokeColor: [
                    "case",
                    ["==", ["get", "kind"], "lesson"],
                    ["get", "color"],
                    mapPalette.pinRing,
                  ],
                  circleStrokeWidth: 3,
                  circleStrokeOpacity: [
                    "match",
                    ["get", "kind"],
                    "live",
                    1,
                    "recent",
                    0.7,
                    1,
                  ],
                  circlePitchAlignment: "viewport",
                  // One size across the tilted map, as the letters and the
                  // dashed ring have, or the ring would come off its pin.
                  circlePitchScale: "viewport",
                }}
              />
              <SymbolLayer
                id="friend-lesson-rings"
                filter={[
                  "all",
                  ["!", ["has", "point_count"]],
                  ["==", ["get", "kind"], "lesson"],
                ]}
                style={{
                  iconImage: "lessonRing",
                  // The ring is 60px in radius in its file; these lay it over
                  // the circle's own stroke at each zoom.
                  iconSize: [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    15,
                    0.142,
                    18,
                    0.242,
                    21,
                    0.292,
                  ],
                  iconAllowOverlap: true,
                  iconIgnorePlacement: true,
                }}
              />
              <SymbolLayer
                id="friend-labels"
                filter={["!", ["has", "point_count"]]}
                minZoomLevel={16.5}
                style={{
                  textField: ["get", "initial"],
                  textFont: ["Noto Sans Bold"],
                  textSize: [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    16.5,
                    9,
                    18,
                    13,
                    21,
                    15,
                  ],
                  textColor: ["get", "textColor"],
                  textAllowOverlap: true,
                  textIgnorePlacement: true,
                }}
              />
            </ShapeSource>

            {/* Your position: the accent dot with a white ring, inside a
                faint circle as wide as the beacon estimate's uncertainty. */}
            <ShapeSource
              id="localUserLocationSource"
              shape={localUserLocationGeoJSON}
            >
              <CircleLayer
                id="local-user-accuracy-circle"
                style={{
                  // Metres to pixels at Otaniemi's latitude, per zoom.
                  circleRadius: [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    10,
                    ["*", ["get", "radius"], 0.0132],
                    12,
                    ["*", ["get", "radius"], 0.0527],
                    15,
                    ["*", ["get", "radius"], 0.4219],
                    17,
                    ["*", ["get", "radius"], 1.6892],
                    19,
                    ["*", ["get", "radius"], 6.7568],
                    20,
                    ["*", ["get", "radius"], 13.5135],
                    21,
                    ["*", ["get", "radius"], 27.027],
                  ],
                  circleColor: mapPalette.accent,
                  circleOpacity: 0.12,
                  circleStrokeColor: mapPalette.accent,
                  circleStrokeWidth: 1,
                  circleStrokeOpacity: 0.3,
                  circlePitchAlignment: "map",
                }}
              />
              <CircleLayer
                id="local-user-shadow"
                style={{
                  circleRadius: 12,
                  circleColor: mapPalette.pinShadow,
                  circleBlur: 0.6,
                  circleTranslate: [0, 1.5],
                  circleTranslateAnchor: "viewport",
                }}
              />
              <CircleLayer
                id="local-user-location-dot"
                style={{
                  circleRadius: 8,
                  circleColor: mapPalette.accent,
                  circleStrokeColor: mapPalette.pinRing,
                  circleStrokeWidth: 3,
                  circlePitchAlignment: "viewport",
                }}
              />
            </ShapeSource>
          </MapView>

          {!canteenVisible && (
            <Animated.View
              pointerEvents={pillsTappable ? "box-none" : "none"}
              onLayout={(event) => {
                pillRowHeight.value = event.nativeEvent.layout.height;
              }}
              style={[styles.pillRow, pillRowStyle]}
            >
              <View
                style={styles.pillColumn}
                pointerEvents={pillsResting ? "box-none" : "none"}
              >
                {nextLesson && lessonPillLabel ? (
                  <MapGlassPill
                    visible={pillsShown}
                    onPress={
                      lessonRoom
                        ? () => handleRoomPress(lessonRoom.id, { focusMap: true })
                        : undefined
                    }
                    accessibilityLabel={[
                      nextLesson.when === "now" ? "Tunti nyt" : "Seuraava tunti",
                      nextLesson.lesson.code || nextLesson.lesson.title,
                      lessonPillLabel,
                      lessonCountdown,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    style={styles.pillShrink}
                  >
                    <View style={[styles.pillBadge, { backgroundColor: theme.accent }]}>
                      <PlatformSymbol
                        ios="graduationcap.fill"
                        android="school"
                        size={11}
                        tintColor={mapPalette.pinRing}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.pillLabel, { color: theme.text }]}
                    >
                      {lessonPillLabel}
                    </Text>
                    {lessonCountdown ? (
                      <Text style={[styles.pillDetail, { color: theme.textMuted }]}>
                        {lessonCountdown}
                      </Text>
                    ) : null}
                  </MapGlassPill>
                ) : null}
                {queueStatus ? (
                  <MapGlassPill
                    visible={pillsShown}
                    onPress={() => setCanteenVisible(true)}
                    accessibilityLabel={`Ruokalinjasto: ${queuePillLabel(queueStatus)}. Avaa vilkkaus ja ruokalista.`}
                    style={styles.pillShrink}
                  >
                    {/* Dressed as a button rather than a label: a filled badge
                        leading, and on iOS a chevron trailing. */}
                    <View
                      style={[
                        styles.pillBadge,
                        {
                          backgroundColor: queueStatus.reporting_open
                            ? getQueueColor(queueStatus.status_level)
                            : theme.textMuted,
                        },
                      ]}
                    >
                      <PlatformSymbol
                        ios="fork.knife"
                        android="restaurant"
                        size={11}
                        tintColor={mapPalette.pinRing}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.pillLabel,
                        {
                          // A stale or closed reading is shown, but quieter.
                          color:
                            !queueStatus.reporting_open || queueStatus.status_is_stale
                              ? theme.textMuted
                              : theme.text,
                        },
                      ]}
                    >
                      {queuePillLabel(queueStatus)}
                    </Text>
                    <DisclosureArrow size={11} color={theme.textMuted} />
                  </MapGlassPill>
                ) : null}
              </View>

              <FloorStepper
                visible={pillsTappable}
                value={selectedFloor}
                onChange={handleFloorChange}
                min={0}
                max={4}
                friendsAbove={friendsAbove}
                friendsBelow={friendsBelow}
              />
            </Animated.View>
          )}

          <GlobalSearch
            friends={placedFriends}
            now={now}
            onFocus={handleSearchFocus}
            onBlur={handleSearchBlur}
            accessory={recenterButton}
            onRoomSelect={(roomId) => {
              cardOpen.current = true;
              handleRoomPress(roomId, { focusMap: true });
            }}
            onFriendSelect={(friend) => {
              cardOpen.current = true;
              focusFriend(friend);
            }}
          />

          <RoomModalSheet
            ref={roomModalRef}
            onDismiss={() => {
              setSelectedRoomId(null);
              setIsRoomCardClosing(false);
            }}
            onClosingChange={setIsRoomCardClosing}
            friends={placedFriends}
            ownLesson={
              nextLesson && lessonRoom
                ? { roomId: lessonRoom.id, ...nextLesson.lesson }
                : null
            }
            onFriendPress={(id) => {
              const friend = friends.find((candidate) => candidate.id === id);
              if (!friend) return;
              roomModalRef.current?.close();
              focusFriend(friend);
            }}
          />

          <FriendModalSheet
            ref={friendModalRef}
            onDismiss={() => setFriendId("")}
            // Low, so the friend is still in sight on the map above it.
            initialSnap="min"
          >
            <FriendProfileSheetContent
              friend={selectedFriend}
              onClose={() => friendModalRef.current?.close()}
              onRemove={async (id) => {
                await handleRemoveFriend(id);
                await refreshFriends();
              }}
              onBlock={async (id) => {
                await handleBlockFriend(id);
                await refreshFriends();
              }}
              onReport={reportFriend}
            />
          </FriendModalSheet>

          <CanteenStatusModal
            visible={canteenVisible}
            status={queueStatus}
            onClose={() => setCanteenVisible(false)}
            onReported={fetchQueueStatus}
          />

          <MapBottomSheet
            ref={mapBottomSheetRef}
            initialSnap="mid"
            hidden={canteenVisible}
            // The friends list scrolls freely at every height; a swipe down
            // while it is at the top steps the sheet to a smaller size.
            swipeDownScrollOffset={friendsScrollOffset}
            animatedPosition={sheetPosition}
            animatedIndex={sheetIndex}
          >
            {({ currentSnapIndex }) => (
              <BottomSheetView
                style={{
                  flex: 1,
                  // Clear over glass, so the sheet's material shows through.
                  backgroundColor: HAS_LIQUID_GLASS
                    ? "transparent"
                    : sheetColors.surface,
                  height: "100%",
                }}
              >
                {/* Enhanced BLE Location Status with local coordinates */}
                {isDebugMode && (
                  <View
                    style={[
                      styles.bleStatusContainer,
                      isDark && {
                        backgroundColor: sheetColors.surface,
                        borderBottomColor: sheetColors.surface,
                      },
                    ]}
                  >
                    <View style={styles.bleStatusRow}>
                      <View
                        style={[
                          styles.bleIndicator,
                          localUserLocation
                            ? styles.bleActive
                            : styles.bleInactive,
                          isDark && { backgroundColor: "#3478F5" },
                        ]}
                      />
                      <Text
                        style={[
                          styles.bleStatusText,
                          isDark && { color: "white" },
                        ]}
                      >
                        {localUserLocation
                          ? `Room: ${
                              localUserLocation.currentRoom || "Unknown"
                            } | Floor: ${
                              localUserLocation.floor
                            } | ±${Math.round(localUserLocation.radius)}m`
                          : "No location detected"}
                      </Text>
                      {localUserLocation && (
                        <Text style={styles.bleBeaconCount}>
                          {localUserLocation.beacons.length} beacon
                          {localUserLocation.beacons.length !== 1 ? "s" : ""}
                        </Text>
                      )}
                    </View>
                    {localUserLocation?.coordinates && (
                      <Text
                        style={[
                          styles.bleCoordinates,
                          isDark && { color: "#AAA" },
                        ]}
                      >
                        📍 {localUserLocation.coordinates[1].toFixed(6)},{" "}
                        {localUserLocation.coordinates[0].toFixed(6)}
                      </Text>
                    )}
                  </View>
                )}

                <BottomSheetFlatList
                  scrollEventsHandlersHook={friendsScrollHandlers}
                  keyboardShouldPersistTaps="handled"
                  ListHeaderComponent={
                    <>
                      <OfflineNotice />
                      {/* Adding a friend sits on the friends' own heading,
                          as iOS sets an add action beside a section, with
                          the waiting requests as a badge on it. */}
                      <View style={styles.friendsSectionRow}>
                        <FriendsSectionHeader />
                        <Pressable
                          onPress={() => router.push("/friends/add")}
                          accessibilityRole="button"
                          accessibilityLabel={
                            requests.length > 0
                              ? `Lisää kaveri, ${requests.length} kaveripyyntöä`
                              : "Lisää kaveri"
                          }
                          hitSlop={8}
                          rippleRadius={20}
                          style={({ pressed }) => [
                            styles.addFriendIconButton,
                            pressed && { opacity: 0.4 },
                          ]}
                        >
                          <PlatformSymbol
                            ios="person.badge.plus"
                            android="person_add"
                            size={22}
                            tintColor={accentColor}
                          />
                          {requests.length > 0 && (
                            <View style={styles.friendRequestBadge}>
                              <Text style={styles.friendRequestBadgeText}>
                                {requests.length}
                              </Text>
                            </View>
                          )}
                        </Pressable>
                      </View>
                      {/* Only once there is somebody to be seen by. */}
                      {sharing === false && friends.length > 0 ? (
                        <NotSharingRow onShared={() => setSharing(true)} />
                      ) : null}
                      {sharing && friends.length > 0 ? <BackgroundLocationRow /> : null}
                    </>
                  }
                  data={placedFriends}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item }) => (
                    <FriendItem
                      friend={item}
                      now={now}
                      onPress={() => focusFriend(item)}
                    />
                  )}
                  // Hairlines between rows, inset to start under the
                  // name as UIKit's are.
                  ItemSeparatorComponent={() => (
                    <View
                      style={[
                        styles.friendSeparator,
                        { backgroundColor: listColors.separator },
                      ]}
                    />
                  )}
                  ListFooterComponent={
                    me ? (
                      <>
                        {placedFriends.length > 0 ? (
                          <View
                            style={[
                              styles.friendSeparator,
                              { backgroundColor: listColors.separator },
                            ]}
                          />
                        ) : null}
                        <MeRow
                          name={me.name}
                          color={me.color}
                          location={
                            localUserLocation
                              ? [
                                  localUserLocation.currentRoom ?? "Tuntematon tila",
                                  localUserLocation.floor != null
                                    ? `${localUserLocation.floor}. krs`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")
                              : null
                          }
                          onPress={userCoordinates ? recenterOnUser : undefined}
                        />
                      </>
                    ) : null
                  }
                  scrollEnabled={currentSnapIndex === 2}
                  contentContainerStyle={{ paddingBottom: 80 }}
                  ListEmptyComponent={
                    friendsLoading ? (
                      <FriendListSkeleton />
                    ) : friendsError ? (
                      <StateView
                        icon="error-outline"
                        message="Kavereiden lataus epäonnistui."
                        actionLabel="Yritä uudelleen"
                        onAction={retryFriends}
                      />
                    ) : (
                      <InviteFriendsCard code={me?.code ?? null} />
                    )
                  }
                />
              </BottomSheetView>
            )}
          </MapBottomSheet>
        </View>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  // The friends list, laid out as a native iOS list: system font, system
  // fills and separators, sizes from UIKit's own search field and rows.
  // The Kaverit heading with the add button at its end, on one baseline.
  friendsSectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: 8,
  },
  // A 40pt target with the glyph centred in it.
  addFriendIconButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  // iOS's own badge: systemRed, a capsule that grows with the count.
  // Placed against the 22pt glyph centred in the 40pt button.
  friendRequestBadge: {
    position: "absolute",
    top: 1,
    right: 0,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: "#FF3B30",
    alignItems: "center",
    justifyContent: "center",
  },
  friendRequestBadgeText: { ...fonts.semiBold, color: "#fff", fontSize: 12 },
  friendSeparator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: FRIEND_ROW_SEPARATOR_INSET,
  },
  map: {
    flex: 1,
  },
  // A glass circle the height of the search field, as its twin.
  recenterButton: {
    width: SEARCH_HEIGHT,
    height: SEARCH_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  pillRow: {
    position: "absolute",
    top: 0,
    left: 14,
    right: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    // Bottoms aligned: the floor stepper is taller than the pills, and
    // everything in the row should sit the same distance above the sheet.
    alignItems: "flex-end",
    gap: 10,
  },
  // Gives way rather than pushing the floor stepper off screen.
  pillColumn: { flexShrink: 1, alignItems: "flex-start", gap: 8 },
  pillShrink: { flexShrink: 1 },
  pillLabel: { ...fonts.medium, fontSize: 14, flexShrink: 1 },
  pillDetail: { ...fonts.medium, fontSize: 14, fontVariant: ["tabular-nums"] },
  pillBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    // Pulls the badge toward the pill's rounded end, as a leading glyph on
    // a capsule button sits.
    marginLeft: -4,
  },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 100,
    backgroundColor: "#3478F5",
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
  },
  fabText: {
    ...fonts.regular,
    color: "white",
    fontSize: 24,
    lineHeight: 28,
  },
  // Modal content styles
  modalContent: {
    flex: 1,
    padding: 20,
  },
  modalTitle: {
    fontSize: 20,
    ...fonts.bold,
    marginBottom: 20,
  },
  bottomSheetContainer: {
    flex: 1,
    backgroundColor: "white",
    zIndex: 1000,
  },
  bottomSheetContent: {
    flex: 1,
    padding: 24,
  },
  bottomSheetTitle: {
    fontSize: 20,
    ...fonts.bold,
    marginBottom: 24,
  },
  bottomSheetButton: {
    backgroundColor: "#3478F5",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  bottomSheetButtonText: {
    color: "white",
    fontSize: 16,
    ...fonts.bold,
  },
  bleStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  bleIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  bleActive: {
    backgroundColor: "#4CAF50",
  },
  bleInactive: {
    backgroundColor: "#9E9E9E",
  },
  bleStatusText: {
    fontSize: 14,
    ...fonts.medium,
    color: "#333",
    flex: 1,
  },
  bleBeaconCount: {
    fontSize: 12,
    color: "#666",
    ...fonts.regular,
  },
  bleCoordinates: {
    fontSize: 11,
    color: "#666",
    marginTop: 4,
    fontFamily: "monospace",
  },
  // BLE Status styles
  bleStatusContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    // borderBottomWidth: 1,
    // borderBottomColor: "#E5E5E5",
    // backgroundColor: "#F8F9FA",
  },
});
