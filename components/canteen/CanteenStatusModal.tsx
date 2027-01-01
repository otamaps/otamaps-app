import { PlatformSymbol } from "@/components/PlatformSymbol";
import { sheetChrome, sheetShadow } from "@/components/sheets/sheetTheme";
import { AppText, Pressable, Row, Surface, useTheme } from "@/components/ui";
import { radii } from "@/constants/theme";
import { OTANIEMI_MENU_URL } from "@/lib/canteenMenu";
import { dietMarks, menuToShow, type CanteenDayMenu, type CanteenMenuSection } from "@/lib/canteenMenuCore";
import { tickSelection } from "@/lib/haptics";
import { isTransientNetworkError } from "@/lib/networkErrors";
import { openExternalUrl } from "@/lib/openExternalUrl";
import {
  CanteenReportError,
  formatElapsedSince,
  formatReportingWindow,
  QUEUE_LEVEL_COLORS,
  QUEUE_LEVEL_LABELS,
  QueueLevel,
  QueueStatus,
  recordCanteenQueueReport,
} from "@/lib/queueService";
import { useSchoolMenus } from "@/lib/schoolMenus";
import { reportHandledError } from "@/lib/sentry";
import { formatLocalISO, parseLocalISO, schoolDayLabel } from "@/lib/wilma/scheduleDates";
import { BottomSheetModal, BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, useColorScheme, View } from "react-native";
import { QueueLine } from "./QueueLine";

type Props = {
  visible: boolean;
  status: QueueStatus | null;
  onClose: () => void;
  onReported: () => Promise<void>;
};

const LEVELS: QueueLevel[] = [1, 2, 3, 4, 5];

/** What the level rests on, so that the reader knows how much to trust it. */
function sourceText(status: QueueStatus): string {
  if (status.status_level == null) {
    return status.report_count > 0
      ? `Vastauksia on ${status.report_count}, ja niitä tarvitaan ${status.min_community_reports}.`
      : "Kukaan ei ole vielä kertonut jonosta.";
  }
  // The database falls back to the day's latest reading when nothing is
  // fresh. It can be several slots old, so its age is said out loud.
  if (status.status_is_stale) {
    const elapsed = formatElapsedSince(status.status_observed_at);
    return `Viimeisin tieto${elapsed ? ` ${elapsed}` : ""}. Tilanne on voinut muuttua.`;
  }
  if (status.status_source === "manual") return "Henkilökunnan arvio";
  if (status.status_source === "crowd") return "Automaattinen arvio liikkeestä";
  return status.contributor_count === 1
    ? "Yhden opiskelijan vastaus"
    : `${status.contributor_count} opiskelijan vastaukset`;
}

// The database tags every rejection with a stable marker, so the user-facing
// copy no longer depends on matching words inside the Postgres error text.
function reportErrorText(error: unknown, status: QueueStatus | null): string {
  if (error instanceof CanteenReportError) {
    switch (error.reason) {
      case "reporting_closed":
        return `Raportointi on avoinna ${formatReportingWindow(status, {
          withClock: true,
        })}.`;
      case "auth_required":
        return "Kirjaudu sisään raportoidaksesi jonotilanteen.";
      case "invalid_level":
        return "Valittu jonotaso ei kelpaa. Yritä uudelleen.";
      case "unknown_area":
        return "Ruokalinjaston raportointi ei ole juuri nyt käytössä.";
    }
  }
  // Anything else carries Supabase's or fetch's own English text, so it is
  // not shown: offline that was "TypeError: Network request failed".
  if (isTransientNetworkError(error)) return "Yhteys ei toimi. Yritä uudelleen.";
  return "Raportointi epäonnistui.";
}

/** The rejections the database names are expected; anything else is a fault. */
function isUnexpectedReportError(error: unknown): boolean {
  if (error instanceof CanteenReportError && error.reason !== "unknown") return false;
  return !isTransientNetworkError(error);
}

function dayTitle(date: string): string {
  const today = new Date();
  if (date === formatLocalISO(today)) return "Tänään ruokana";
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  return date === formatLocalISO(tomorrow) ? "Huomenna ruokana" : "Seuraava kouluruoka";
}

const isVegetarian = (section: CanteenMenuSection) => /kasvis|vega/i.test(section.title);

function DayMenu({ menu }: { menu: CanteenDayMenu }) {
  const day = parseLocalISO(menu.date);
  const sections = [...menu.sections].sort((a, b) => Number(isVegetarian(a)) - Number(isVegetarian(b)));
  return (
    <>
      <View style={styles.sectionHead}>
        <AppText variant="title" accessibilityRole="header">
          {dayTitle(menu.date)}
        </AppText>
        {day ? (
          <AppText variant="meta" color="textMuted">
            {schoolDayLabel(day)}
          </AppText>
        ) : null}
      </View>
      <Surface style={styles.card}>
        {sections.map((section, index) => (
          <Row key={`${section.title}-${index}`}>
            <View style={styles.dishes}>
              <AppText variant="meta" color="textMuted">
                {/* The caterer's own title is long and has the serving times in it. */}
                {isVegetarian(section) ? "Kasvis" : "Lounas"}
              </AppText>
              {section.meals.map((meal, order) => {
                const diets = dietMarks(meal);
                return (
                  <View key={`${meal.name}-${order}`} style={styles.dish}>
                    <AppText
                      variant={order === 0 ? "sectionTitle" : "bodySmall"}
                      color={order === 0 ? "text" : "textSecondary"}
                      style={styles.dishName}
                    >
                      {meal.name}
                    </AppText>
                    {diets ? (
                      <AppText variant="caption" color="textMuted" style={styles.diets}>
                        {diets}
                      </AppText>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </Row>
        ))}
      </Surface>
    </>
  );
}

/**
 * The canteen: how long the queue is while there is one, and the food. Outside
 * the reporting hours, which is most of the day, there is no queue to show or
 * tell about, so only the food is here.
 */
export default function CanteenStatusModal({ visible, status, onClose, onReported }: Props) {
  const theme = useTheme();
  const isDark = useColorScheme() === "dark";
  const sheetRef = useRef<BottomSheetModal>(null);
  const { days: menus, failed: menuError, staleText } = useSchoolMenus(visible);
  const [sending, setSending] = useState<QueueLevel | null>(null);
  const [sent, setSent] = useState<QueueLevel | null>(null);

  const snapPoints = useMemo(() => ["70%", "94%"], []);

  // The caller still owns visibility as a plain boolean, so the sheet is driven
  // from it rather than through an imperative handle like the other sheets.
  //
  // `dismiss()` must never run before a `present()`: on a modal that has never
  // been presented there is no inner sheet to force-close, so gorhom's status
  // latches at DISMISSING and its portal render is skipped from then on — the
  // sheet would silently never open again.
  const presented = useRef(false);
  useEffect(() => {
    if (visible) {
      presented.current = true;
      sheetRef.current?.present();
    } else if (presented.current) {
      presented.current = false;
      sheetRef.current?.dismiss();
    }
  }, [visible]);

  const report = async (level: QueueLevel) => {
    if (sending || !status?.reporting_open) return;
    tickSelection();
    setSending(level);
    try {
      await recordCanteenQueueReport(level, status);
      setSent(level);
      await onReported();
    } catch (error) {
      if (isUnexpectedReportError(error)) {
        reportHandledError(error, { area: "queue", operation: "record_report" });
      }
      Alert.alert("Vastausta ei voitu tallentaa", reportErrorText(error, status));
    } finally {
      setSending(null);
    }
  };

  const open = Boolean(status?.reporting_open);
  const answered = Boolean(status?.current_user_reported);
  // An answer holds for one slot, and the next slot starts with none.
  const picked = sending ?? (answered ? sent : null);
  const menu = menus ? menuToShow(menus, new Date()) : null;
  const answers = status?.current_user_contributions ?? 0;

  return (
    <BottomSheetModal
      ref={sheetRef}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      enablePanDownToClose
      onDismiss={() => {
        presented.current = false;
        onClose();
      }}
      style={sheetShadow}
      {...sheetChrome(isDark)}
    >
      <BottomSheetScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <View style={styles.headText}>
            <AppText variant="heading3" accessibilityRole="header">
              Ruokalinjasto
            </AppText>
            {open ? null : (
              <AppText variant="meta" color="textMuted">
                Jonotilanne näkyy {formatReportingWindow(status, { withClock: true })}
              </AppText>
            )}
          </View>
          <Pressable
            accessibilityLabel="Sulje ruokalinjaston tiedot"
            accessibilityRole="button"
            hitSlop={10}
            onPress={onClose}
            style={({ pressed }) => [styles.close, { backgroundColor: theme.card }, pressed && styles.pressed]}
          >
            <PlatformSymbol ios="xmark" android="close" size={15} weight="semibold" tintColor={theme.textSecondary} />
          </Pressable>
        </View>

        {open && status ? (
          <>
            <Surface style={styles.card}>
              <View style={[styles.queue, { backgroundColor: theme.card }]}>
                <View>
                  <AppText variant="heading2">
                    {status.status_level == null
                      ? "Ei vielä tietoa"
                      : status.status_level === 1
                        ? "Ei jonoa"
                        : `${QUEUE_LEVEL_LABELS[status.status_level]} jono`}
                  </AppText>
                  <AppText variant="bodySmall" color="textSecondary">
                    {sourceText(status)}
                  </AppText>
                </View>
                <QueueLine level={status.status_level} />
              </View>
            </Surface>

            <View style={styles.sectionHead}>
              <AppText variant="title" accessibilityRole="header">
                Millainen jono on nyt?
              </AppText>
            </View>
            <View style={styles.levels}>
              {LEVELS.map((level) => (
                <Pressable
                  key={level}
                  onPress={() => void report(level)}
                  disabled={sending !== null}
                  rippleRadius={radii.lg}
                  accessibilityRole="button"
                  accessibilityLabel={`Jonon pituus: ${QUEUE_LEVEL_LABELS[level]}`}
                  accessibilityState={{ selected: picked === level, busy: sending === level }}
                  style={({ pressed }) => [
                    styles.level,
                    {
                      backgroundColor: theme.card,
                      borderColor: picked === level ? QUEUE_LEVEL_COLORS[level] : theme.card,
                    },
                    pressed && styles.levelPressed,
                  ]}
                >
                  <View style={styles.barArea}>
                    {sending === level ? (
                      <ActivityIndicator size="small" color={theme.textMuted} />
                    ) : (
                      <View
                        style={[styles.bar, { height: 6 + level * 6, backgroundColor: QUEUE_LEVEL_COLORS[level] }]}
                      />
                    )}
                  </View>
                  <AppText
                    variant="caption"
                    color={picked === level ? "text" : "textSecondary"}
                    style={styles.levelLabel}
                    numberOfLines={2}
                    maxFontSizeMultiplier={1.2}
                  >
                    {QUEUE_LEVEL_LABELS[level]}
                  </AppText>
                </Pressable>
              ))}
            </View>
            <AppText variant="meta" color="textMuted" style={styles.note} accessibilityLiveRegion="polite">
              {answered
                ? "Kiitos! Voit vaihtaa vastaustasi, jos tilanne muuttuu."
                : `${answers === 1 ? "Olet vastannut kerran. " : answers > 1 ? `Olet vastannut ${answers} kertaa. ` : ""}Mitä useammin vastaat, sitä enemmän vastauksesi painaa.`}
            </AppText>
          </>
        ) : null}

        {menu ? (
          <>
            <DayMenu menu={menu} />
            {staleText ? (
              <AppText variant="meta" color="textMuted" style={styles.note}>
                {staleText}
              </AppText>
            ) : null}
          </>
        ) : (
          <View style={styles.noMenu}>
            {!menus && !menuError ? (
              <ActivityIndicator color={theme.accent} />
            ) : (
              <>
                <PlatformSymbol ios="fork.knife" android="restaurant" size={24} tintColor={theme.textFaint} />
                <AppText variant="bodySmall" color="textMuted" style={styles.centred}>
                  {menuError ? "Ruokalistaa ei saatu ladattua juuri nyt." : "Seuraavaa ruokalistaa ei ole vielä julkaistu."}
                </AppText>
              </>
            )}
          </View>
        )}

        <Surface>
          <Row
            onPress={() => {
              // The sheet lies over every screen, so it would hide the page.
              onClose();
              router.push("/me/lunch");
            }}
          >
            <AppText variant="rowTitle" style={styles.dishName}>
              Koko viikon ruoat
            </AppText>
          </Row>
          <Row onPress={() => void openExternalUrl(OTANIEMI_MENU_URL)} chevron={false}>
            <AppText variant="rowTitle" style={styles.dishName}>
              Alkuperäinen ruokalista
            </AppText>
            <PlatformSymbol ios="arrow.up.right" android="open_in_new" size={15} tintColor={theme.textFaint} />
          </Row>
        </Surface>
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  // Clear of the tab bar, which floats over the foot of the sheet.
  content: { paddingTop: 6, paddingBottom: 110 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 20 },
  headText: { flex: 1 },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  card: { borderRadius: radii.xl, borderCurve: "continuous" },
  queue: { padding: 18, gap: 20 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    marginTop: 28,
    // The group under it brings the rest of the gap.
    marginBottom: -12,
  },
  levels: { flexDirection: "row", gap: 8, paddingHorizontal: 16, marginTop: 24 },
  level: {
    flex: 1,
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 2,
    paddingTop: 12,
    paddingBottom: 10,
    borderRadius: radii.lg,
    borderCurve: "continuous",
    borderWidth: 2,
  },
  levelPressed: { transform: [{ scale: 0.96 }] },
  barArea: { height: 36, justifyContent: "flex-end" },
  bar: { width: 14, borderRadius: 5 },
  // Two lines for every one, as the longest name takes them.
  levelLabel: { textAlign: "center", minHeight: 32 },
  note: { paddingHorizontal: 20, marginTop: 10 },
  dishes: { flex: 1, gap: 4, paddingVertical: 2 },
  dish: { flexDirection: "row", alignItems: "baseline", gap: 12 },
  dishName: { flex: 1 },
  diets: { maxWidth: "35%", textAlign: "right" },
  noMenu: { alignItems: "center", justifyContent: "center", gap: 8, minHeight: 120, paddingHorizontal: 20, marginTop: 24 },
  centred: { textAlign: "center" },
});
