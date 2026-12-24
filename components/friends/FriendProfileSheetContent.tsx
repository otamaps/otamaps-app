import { fonts } from "@/constants/typography";
import { TimeGrid } from "@/components/home/TimeGrid";
import { GlassSurface, HAS_LIQUID_GLASS } from "@/components/map/GlassSurface";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import { nativeListColors, sheetPalette } from "@/components/sheets/sheetTheme";
import { AppText, useTheme } from "@/components/ui";
import { colors } from "@/constants/theme";
import { formatClassLabel } from "@/lib/classLabel";
import { getReadableLabelColor } from "@/lib/color";
import { friendPlaceDetails } from "@/lib/friendPresenceCore";
import type { PlacedFriend } from "@/lib/friendsHandler";
import { colourFriendWeek, fetchFriendWeek, type FriendWeek } from "@/lib/friendTimetable";
import { reportHandledError } from "@/lib/sentry";
import { pageDays, visibleDays } from "@/lib/wilma/dayAgendaCore";
import {
  formatLocalISO,
  getActiveSchoolDay,
  getMondayOfWeek,
  parseLocalISO,
} from "@/lib/wilma/scheduleDates";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";

type Props = {
  friend: PlacedFriend | null;
  onClose: () => void;
  /** Takes the map to them. Absent where the map is already behind the sheet. */
  onShowOnMap?: (friendId: string) => void;
  onRemove: (friendId: string) => Promise<void>;
  onBlock: (friendId: string) => Promise<void>;
  onReport: (friendId: string, reason: string) => Promise<void>;
};

/**
 * An hour of the friend's grid. Fixed, not shared out from the screen as on
 * the Wilma tab: the grid is one section of a sheet, so 8–17 runs to about
 * 400pt and leaves the location above it in view.
 */
const FRIEND_HOUR_HEIGHT = 44;

function nowClock(): string {
  return new Date().toTimeString().slice(0, 5);
}

function mondayISO(iso: string): string | null {
  const date = parseLocalISO(iso);
  return date ? formatLocalISO(getMondayOfWeek(0, date)) : null;
}

export default function FriendProfileSheetContent({
  friend,
  onClose,
  onShowOnMap,
  onRemove,
  onBlock,
  onReport,
}: Props) {
  const theme = useTheme();
  const isDark = useColorScheme() === "dark";
  const list = nativeListColors(isDark);
  const accent = isDark ? colors.accentDark : colors.accent;
  const [actionPending, setActionPending] = useState(false);
  const [reportVisible, setReportVisible] = useState(false);
  const [reportReason, setReportReason] = useState("");

  // The friend's timetable, three days at a time on the same grid as the
  // Wilma tab's, a week fetched as it scrolls into view. Opens on the
  // current school day, which on a weekend is Monday.
  const [selected, setSelected] = useState(() => formatLocalISO(getActiveSchoolDay()));
  const [weeks, setWeeks] = useState<Record<string, FriendWeek>>({});
  const [failedWeeks, setFailedWeeks] = useState<string[]>([]);
  const [inFlight] = useState(() => new Set<string>());
  const [clock, setClock] = useState(nowClock);
  const todayISO = formatLocalISO(new Date());
  const friendId = friend?.id;
  // Everything about a week is kept under the friend as well as its Monday.
  // The sheet stays mounted from one friend to the next, and an answer for
  // the one before can arrive last: under the Monday alone it became this
  // friend's lessons.
  const weekKey = useCallback(
    (iso: string) => {
      const monday = mondayISO(iso);
      return friendId && monday ? `${friendId}:${monday}` : null;
    },
    [friendId],
  );

  useEffect(() => {
    const id = setInterval(() => setClock(nowClock()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Another friend opened in the same sheet starts over, on today.
  useEffect(() => {
    inFlight.clear();
    setWeeks({});
    setFailedWeeks([]);
    setSelected(formatLocalISO(getActiveSchoolDay()));
    setReportReason("");
    setReportVisible(false);
  }, [friendId, inFlight]);

  const ensureWeek = useCallback(
    (iso: string) => {
      const key = weekKey(iso);
      if (!friendId || !key || weeks[key] || inFlight.has(key)) return;
      inFlight.add(key);
      setFailedWeeks((current) => current.filter((week) => week !== key));
      const monday = getMondayOfWeek(0, parseLocalISO(iso) ?? new Date());
      fetchFriendWeek(friendId, monday)
        .then(async (week) => {
          setWeeks((current) => ({ ...current, [key]: week }));
          const coloured = await colourFriendWeek(week, monday);
          setWeeks((current) => ({ ...current, [key]: coloured }));
        })
        .catch((error) => {
          reportHandledError(error, { area: "friends", operation: "load_friend_week" });
          setFailedWeeks((current) => [...current, key]);
        })
        .finally(() => inFlight.delete(key));
    },
    [friendId, weekKey, weeks, inFlight],
  );

  // The three days on screen, and the days either side, so a column
  // scrolled into view already has its lessons.
  const visible = useMemo(() => visibleDays(selected, "three"), [selected]);
  useEffect(() => {
    for (const iso of visible) ensureWeek(iso);
    ensureWeek(pageDays(selected, "three", -1));
    ensureWeek(pageDays(selected, "three", 1));
  }, [visible, selected, ensureWeek]);

  const dayFor = useCallback(
    (iso: string) => {
      const key = weekKey(iso);
      return key ? weeks[key]?.days.find((day) => day.iso === iso) : undefined;
    },
    [weekKey, weeks],
  );

  const visibleWeeks = [...new Set(visible.map(weekKey))];
  const showsStale = visibleWeeks.some((key) => key && weeks[key]?.stale);
  const failed = visibleWeeks.some((key) => key && failedWeeks.includes(key));
  const retry = () => {
    for (const iso of visible) ensureWeek(iso);
  };

  if (!friend) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={[styles.emptyText, { color: list.secondaryLabel }]}>
          Kaverin tietoja ei löytynyt.
        </Text>
      </View>
    );
  }

  const runDestructiveAction = (
    title: string,
    message: string,
    action: () => Promise<void>,
  ) => {
    Alert.alert(title, message, [
      { text: "Peruuta", style: "cancel" },
      {
        text: "Kyllä",
        style: "destructive",
        onPress: async () => {
          setActionPending(true);
          try {
            await action();
            onClose();
          } catch (error) {
            console.error("Friend action failed", error);
            Alert.alert("Virhe", "Toiminto epäonnistui. Yritä uudelleen.");
          } finally {
            setActionPending(false);
          }
        },
      },
    ]);
  };

  const submitReport = async () => {
    const reason = reportReason.trim();
    if (!reason) return;
    setActionPending(true);
    try {
      await onReport(friend.id, reason);
      setReportVisible(false);
      setReportReason("");
      Alert.alert("Ilmoitus lähetetty", "Kiitos ilmoituksesta.");
    } catch (error) {
      console.error("Friend report failed", error);
      Alert.alert("Virhe", "Ilmoituksen lähettäminen epäonnistui.");
    } finally {
      setActionPending(false);
    }
  };

  const { title: locationText, detail: locationDetail } = friendPlaceDetails(
    friend.place,
    new Date(),
  );
  const locationIcon =
    friend.place.kind === "lesson"
      ? ({ ios: "calendar", android: "calendar_today" } as const)
      : friend.place.kind === "unknown"
        ? ({ ios: "location.slash", android: "location_disabled" } as const)
        : ({ ios: "location.fill", android: "near_me" } as const);
  // Nowhere to go to for someone whose place is not known.
  const canShowOnMap = !!onShowOnMap && friend.place.kind !== "unknown" && friend.place.floor !== null;
  const avatarColor = friend.color || "#3478F5";

  // The three ways out of a friendship, as the destructive section that
  // closes an iOS contact card: one inset group of red rows.
  const destructiveActions = [
    {
      label: "Poista kaveri",
      onPress: () =>
        runDestructiveAction(
          `Poista ${friend.name}`,
          "Haluatko varmasti poistaa tämän kaverin?",
          () => onRemove(friend.id),
        ),
    },
    {
      label: "Estä käyttäjä",
      onPress: () =>
        runDestructiveAction(
          `Estä ${friend.name}`,
          "Estetty käyttäjä ei enää näe sijaintiasi tai jakamaasi lukujärjestystä.",
          () => onBlock(friend.id),
        ),
    },
    { label: "Ilmoita käyttäjästä", onPress: () => setReportVisible(true) },
  ];

  return (
    <>
      <View style={styles.header}>
        <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
          <Text
            style={[
              styles.avatarText,
              { color: getReadableLabelColor(avatarColor) },
            ]}
          >
            {friend.name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.headerText}>
          <Text style={[styles.name, { color: list.label }]} numberOfLines={2}>
            {friend.name}
          </Text>
          {!!friend.class && (
            <Text style={[styles.className, { color: list.secondaryLabel }]}>
              {formatClassLabel(friend.class)}
            </Text>
          )}
        </View>
        {/* iOS 26's close control in a sheet: a glass circle with an ✕. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sulje kaverin tiedot"
          hitSlop={8}
          onPress={onClose}
          style={({ pressed }) => [
            !HAS_LIQUID_GLASS && pressed && styles.pressed,
          ]}
        >
          <GlassSurface
            radius={18}
            interactive
            solid={sheetPalette(isDark).card}
            style={styles.closeButton}
          >
            <PlatformSymbol
              ios="xmark"
              android="close"
              size={14}
              weight="semibold"
              tintColor={list.secondaryLabel}
            />
          </GlassSurface>
        </Pressable>
      </View>

      <Pressable
        disabled={!canShowOnMap}
        onPress={() => onShowOnMap?.(friend.id)}
        accessibilityRole={canShowOnMap ? "button" : "text"}
        accessibilityHint={canShowOnMap ? "Näyttää kaverin kartalla" : undefined}
        style={({ pressed }) => [
          styles.group,
          styles.locationCell,
          { backgroundColor: pressed ? list.highlight : list.fill },
        ]}
      >
        <PlatformSymbol
          ios={locationIcon.ios}
          android={locationIcon.android}
          size={18}
          tintColor={friend.place.kind === "live" ? accent : list.secondaryLabel}
        />
        <View style={styles.locationText}>
          <Text style={[styles.cellTitle, { color: list.label }]}>
            {locationText}
          </Text>
          {!!locationDetail && (
            <Text style={[styles.cellSubtitle, { color: list.secondaryLabel }]}>
              {locationDetail}
            </Text>
          )}
        </View>
        {canShowOnMap && (
          <PlatformSymbol
            ios="chevron.right"
            android="chevron_right"
            size={13}
            weight="semibold"
            tintColor={list.tertiaryLabel}
          />
        )}
      </Pressable>

      <View style={styles.scheduleHeading}>
        <AppText variant="sectionTitle">Lukujärjestys</AppText>
        <AppText variant="caption" color="textMuted">
          Vain kaverin jakamat oppitunnit
        </AppText>
      </View>
      <TimeGrid
        mode="three"
        selectedISO={selected}
        todayISO={todayISO}
        clock={clock}
        dayFor={dayFor}
        version={weeks}
        onSettle={setSelected}
        onShowDay={ensureWeek}
        hourHeight={FRIEND_HOUR_HEIGHT}
        sidePadding={0}
      />

      {failed && (
        <Pressable
          accessibilityRole="button"
          onPress={retry}
          style={({ pressed }) => [styles.footer, pressed && styles.pressed]}
        >
          <PlatformSymbol ios="exclamationmark.circle" android="error" size={13} tintColor={theme.danger} />
          <AppText variant="caption" color="textMuted" style={styles.footerText}>
            Lukujärjestystä ei voitu ladata. Napauta ja yritä uudelleen.
          </AppText>
        </Pressable>
      )}

      {/* Said as iOS says it, in a section footer: small grey text under
          the schedule, not a coloured banner competing with it. */}
      {showsStale && (
        <View style={styles.footer}>
          <PlatformSymbol
            ios="clock.arrow.circlepath"
            android="history"
            size={13}
            tintColor={list.secondaryLabel}
          />
          <Text style={[styles.footerText, { color: list.secondaryLabel }]}>
            Tämän viikon lukujärjestys ei ole saatavilla, joten yllä oleva voi
            olla vanhentunut.
          </Text>
        </View>
      )}

      <View
        style={[
          styles.group,
          styles.actionsGroup,
          // A step lighter than the system fill in light mode, where the
          // full fill read heavy under three red labels. Dark keeps it.
          { backgroundColor: isDark ? list.fill : "rgba(118,118,128,0.07)" },
        ]}
      >
        {destructiveActions.map((action, index) => (
          <React.Fragment key={action.label}>
            {index > 0 && (
              <View
                style={[styles.separator, { backgroundColor: list.separator }]}
              />
            )}
            <Pressable
              accessibilityRole="button"
              disabled={actionPending}
              onPress={action.onPress}
              style={({ pressed }) => [
                styles.actionRow,
                pressed && { backgroundColor: list.highlight },
              ]}
            >
              <Text style={styles.actionText}>{action.label}</Text>
            </Pressable>
          </React.Fragment>
        ))}
      </View>

      <Modal
        animationType="fade"
        transparent
        visible={reportVisible}
        onRequestClose={() => !actionPending && setReportVisible(false)}
      >
        <View style={styles.reportBackdrop}>
          <View
            style={[
              styles.reportDialog,
              { backgroundColor: isDark ? "#2C2C2E" : "#FFFFFF" },
            ]}
          >
            <Text style={[styles.reportTitle, { color: list.label }]}>
              Ilmoita käyttäjästä
            </Text>
            <Text
              style={[styles.reportDescription, { color: list.secondaryLabel }]}
            >
              Kerro lyhyesti, miksi ilmoitat käyttäjästä {friend.name}.
            </Text>
            <TextInput
              autoFocus
              editable={!actionPending}
              multiline
              maxLength={500}
              onChangeText={setReportReason}
              placeholder="Ilmoituksen syy"
              placeholderTextColor={list.tertiaryLabel}
              selectionColor={accent}
              style={[
                styles.reportInput,
                { backgroundColor: list.fill, color: list.label },
              ]}
              value={reportReason}
            />
            <View style={styles.reportActions}>
              <Pressable
                accessibilityRole="button"
                disabled={actionPending}
                onPress={() => setReportVisible(false)}
                style={({ pressed }) => [
                  styles.dialogButton,
                  { backgroundColor: list.fill },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.dialogButtonText, { color: list.label }]}>
                  Peruuta
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled: !reportReason.trim() || actionPending,
                  busy: actionPending,
                }}
                disabled={!reportReason.trim() || actionPending}
                onPress={() => void submitReport()}
                style={({ pressed }) => [
                  styles.dialogButton,
                  { backgroundColor: accent },
                  (!reportReason.trim() || actionPending) &&
                    styles.submitDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {actionPending ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={[styles.dialogButtonText, styles.submitText]}>
                    Lähetä
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

// The system font and UIKit's own colours throughout, as the map's sheet
// and controls: no fontFamily anywhere below.
const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 20,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { ...fonts.semiBold, fontSize: 24 },
  headerText: { flex: 1 },
  // UIKit's title2.
  name: { ...fonts.bold, fontSize: 22 },
  className: { ...fonts.regular, fontSize: 15, marginTop: 2 },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  // An inset grouped section, as in Settings or a contact card.
  group: { borderRadius: 14, borderCurve: "continuous", overflow: "hidden" },
  locationCell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  locationText: { flex: 1 },
  cellTitle: { ...fonts.regular, fontSize: 17 },
  cellSubtitle: { ...fonts.regular, fontSize: 14, marginTop: 2 },
  // Well below the fold, so removing, blocking or reporting a friend takes
  // a deliberate scroll rather than sitting under a thumb on open.
  actionsGroup: {
    marginTop: Math.round(Dimensions.get("window").height * 0.45),
    // Room after the last row, so it clears the home indicator and the
    // sheet's bottom edge comfortably instead of ending flush with them.
    marginBottom: 67,
  },
  scheduleHeading: { gap: 2, marginTop: 24, marginBottom: 8, paddingHorizontal: 4 },
  footer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    paddingHorizontal: 4,
    marginTop: 8,
  },
  footerText: { ...fonts.regular, flex: 1, fontSize: 13, lineHeight: 18 },
  actionRow: { minHeight: 46, justifyContent: "center", paddingHorizontal: 16 },
  // systemRed: the destructive role's own colour.
  actionText: { ...fonts.regular, color: "#FF3B30", fontSize: 17 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  pressed: { opacity: 0.6 },
  emptyContainer: {
    minHeight: 160,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: { ...fonts.regular, fontSize: 15 },
  reportBackdrop: {
    flex: 1,
    backgroundColor: "#00000066",
    justifyContent: "center",
    padding: 24,
  },
  reportDialog: { borderRadius: 26, borderCurve: "continuous", padding: 20 },
  reportTitle: { ...fonts.semiBold, fontSize: 17, textAlign: "center" },
  reportDescription: {
    ...fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
    textAlign: "center",
  },
  reportInput: {
    ...fonts.regular,
    minHeight: 100,
    marginTop: 16,
    borderRadius: 12,
    padding: 12,
    fontSize: 17,
    textAlignVertical: "top",
  },
  reportActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  // Equal-width capsules, as iOS 26 sets an alert's two actions.
  dialogButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  dialogButtonText: { ...fonts.semiBold, fontSize: 17 },
  submitDisabled: { opacity: 0.4 },
  submitText: { color: "#FFFFFF" },
});
