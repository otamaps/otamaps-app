import useBLEScanner from "@/components/functions/bleScanner";
import { AppText, Row, StateView, useNativeHeader, useTheme } from "@/components/ui";
import type { RoomPrint } from "@/lib/bleFloorCore";
import { getTrackingSnapshot } from "@/lib/bleTrackingRuntime";
import { exportRoomPrints, getRoomPrints, loadRoomPrints, removeRoomRecording } from "@/lib/roomPrints";
import { ROOM_RECORDING_MS, recordRoom } from "@/lib/roomRecorder";
import { useRoomStore, type Room } from "@/lib/roomService";
import { reportHandledError } from "@/lib/sentry";
import { Stack } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Share, StyleSheet, View } from "react-native";

const RECORDING_SECONDS = ROOM_RECORDING_MS / 1000;

/** Where the tracker thinks the phone is now, to check the floor against. */
function CurrentPlace() {
  const { floor, currentRoom, diagnostics } = useBLEScanner();
  const text =
    diagnostics.selectedBeaconId === null
      ? "Yhtään majakkaa ei kuulu juuri nyt."
      : [floor === null ? "Kerros ei tiedossa" : `${floor}. kerros`, currentRoom]
          .filter(Boolean)
          .join(" · ");
  return (
    <View style={styles.text}>
      <AppText variant="caption" color="textMuted">
        Olet nyt sovelluksen mukaan täällä
      </AppText>
      <AppText variant="rowTitle">{text}</AppText>
    </View>
  );
}

/**
 * Records what each room hears of the beacons, so that the floor can be told
 * where counting them is not enough. Kept on this phone and used at once; the
 * share button gives the text that goes into `lib/roomPrints.json`, which is
 * how the recordings reach everyone else.
 */
export default function RoomPrintsScreen() {
  const theme = useTheme();
  const { rooms, loading, error, fetchRooms } = useRoomStore();
  const [query, setQuery] = useState("");
  const [prints, setPrints] = useState<RoomPrint[]>([]);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const recording = useRef<AbortController | null>(null);

  useEffect(() => {
    void fetchRooms();
    void loadRoomPrints().then(() => setPrints(getRoomPrints()));
    // Left halfway, the rest would be heard from the corridor.
    return () => recording.current?.abort();
  }, [fetchRooms]);

  useEffect(() => {
    if (!recordingId) return;
    const timer = setInterval(() => setSecondsLeft((left) => Math.max(0, left - 1)), 1000);
    return () => clearInterval(timer);
  }, [recordingId]);

  const record = async (room: Room) => {
    if (recording.current) return;
    // Not started from here: whether to look for beacons at all is the
    // user's own choice in the settings.
    if (getTrackingSnapshot().diagnostics.status !== "scanning") {
      Alert.alert(
        "Paikannus ei ole käynnissä",
        "Kytke Bluetooth päälle ja ota sijainnin jakaminen käyttöön asetuksista.",
      );
      return;
    }
    const controller = new AbortController();
    recording.current = controller;
    setSecondsLeft(RECORDING_SECONDS);
    setRecordingId(room.id);
    try {
      const print = await recordRoom(
        { roomId: room.id, roomNumber: room.room_number, floor: String(room.floor) },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setPrints(getRoomPrints());
      if (!print) {
        Alert.alert("Mitään ei tallennettu", "Yhtään majakkaa ei kuulunut tässä huoneessa.");
      }
    } catch (cause) {
      reportHandledError(cause, { area: "ble.room_prints", operation: "record_room" });
      Alert.alert("Mittaus ei onnistunut", "Yritä uudelleen.");
    } finally {
      recording.current = null;
      setRecordingId(null);
    }
  };

  const openRoom = (room: Room, print: RoomPrint | undefined) => {
    if (recording.current) return;
    const start = { text: "Aloita mittaus", onPress: () => void record(room) };
    const remove = {
      text: "Poista mittaus",
      style: "destructive" as const,
      onPress: () =>
        void removeRoomRecording(room.id)
          .then(() => setPrints(getRoomPrints()))
          .catch(() => Alert.alert("Poistaminen ei onnistunut", "Yritä uudelleen.")),
    };
    Alert.alert(
      `Huone ${room.room_number}`,
      `Seiso huoneen keskellä puhelin kädessä. Mittaus kestää ${RECORDING_SECONDS} sekuntia.`,
      [{ text: "Peruuta", style: "cancel" }, ...(print ? [remove] : []), start],
    );
  };

  const share = useCallback(() => {
    void Share.share({ message: exportRoomPrints() }).catch(() => undefined);
  }, []);

  const header = useNativeHeader({
    title: "Huoneiden mittaus",
    background: "card",
    searchPlaceholder: "Hae tilan numerolla tai nimellä",
    onSearch: setQuery,
    action: {
      icon: "square.and.arrow.up",
      androidIcon: "share",
      onPress: share,
      accessibilityLabel: "Jaa mittaukset",
      disabled: prints.length === 0,
    },
  });

  const printById = useMemo(
    () => new Map(prints.map((print) => [print.roomId, print])),
    [prints],
  );
  const shown = useMemo(() => {
    const wanted = query.trim().toLocaleLowerCase("fi-FI");
    return rooms
      .filter(
        (room) =>
          // Without a floor a recording has nothing to tell.
          room.floor != null &&
          !!room.room_number &&
          `${room.room_number} ${room.title ?? ""}`.toLocaleLowerCase("fi-FI").includes(wanted),
      )
      .sort(
        (a, b) =>
          a.floor - b.floor ||
          a.room_number.localeCompare(b.room_number, "fi-FI", { numeric: true }),
      );
  }, [rooms, query]);

  return (
    <>
      <Stack.Screen options={header} />
      <FlatList
        data={shown}
        extraData={[printById, recordingId, secondsLeft]}
        keyExtractor={(room) => room.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <CurrentPlace />
            <AppText variant="bodySmall" color="textMuted">
              {`Mitattu ${prints.length} tilaa. Mittaukset ovat heti käytössä tässä puhelimessa, ja jakamalla ne saa kaikkien sovellukseen.`}
            </AppText>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <StateView loading />
          ) : error ? (
            <StateView
              icon="error-outline"
              message="Tilojen lataaminen epäonnistui."
              actionLabel="Yritä uudelleen"
              onAction={() => void fetchRooms(true)}
            />
          ) : (
            <StateView message="Tiloja ei löytynyt." />
          )
        }
        renderItem={({ item }) => {
          const print = printById.get(item.id);
          const active = item.id === recordingId;
          return (
            <Row onPress={() => openRoom(item, print)} chevron={false}>
              <View style={styles.rowText}>
                <AppText variant="rowTitle">
                  {[item.room_number, item.title].filter(Boolean).join(" · ")}
                </AppText>
                <AppText variant="caption" color={active ? "accent" : "textMuted"}>
                  {active
                    ? `Mitataan, ${secondsLeft} s jäljellä. Pysy paikallasi.`
                    : `${item.floor}. kerros · ${
                        print ? `kuultiin ${Object.keys(print.heard).length} majakkaa` : "ei mitattu"
                      }`}
                </AppText>
              </View>
              {active ? <ActivityIndicator color={theme.accent} /> : null}
            </Row>
          );
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 12 },
  text: { gap: 2 },
  rowText: { flex: 1, gap: 2 },
});
