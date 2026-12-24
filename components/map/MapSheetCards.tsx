import { PlatformSymbol } from "@/components/PlatformSymbol";
import { nativeListColors, sheetPalette } from "@/components/sheets/sheetTheme";
import { useTheme } from "@/components/ui";
import { fonts } from "@/constants/typography";
import { finnishTime, type LessonPick } from "@/lib/mapSheetCore";
import {
  formatElapsedSince,
  formatReportingWindow,
  getQueueColor,
  getQueueLabel,
  type QueueStatus,
} from "@/lib/queueService";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

type Glyph = {
  ios: ComponentProps<typeof PlatformSymbol>["ios"];
  android: ComponentProps<typeof PlatformSymbol>["android"];
};

/** A glyph on a filled disc, as the map's own badges and Apple Maps' places. */
export function PlaceDisc({
  glyph,
  fill,
  tint,
  size = 40,
}: {
  glyph: Glyph;
  fill: string;
  tint: string;
  size?: number;
}) {
  return (
    <View
      style={[
        styles.disc,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: fill },
      ]}
    >
      <PlatformSymbol
        ios={glyph.ios}
        android={glyph.android}
        size={Math.round(size * 0.45)}
        tintColor={tint}
      />
    </View>
  );
}

/** Minutes as the card counts them down: "6 min", or "1 h 20 min". */
function countdown(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

type NextLessonProps = {
  pick: LessonPick;
  /** "2239 Biologia · 2. krs", or the lesson's own room text when unmatched. */
  place: string;
  /** Takes the map to the room. Absent when the room is not on the map. */
  onShow?: () => void;
};

/**
 * The lesson to go to next, heading the sheet: what it is, where, and how
 * soon, with the one action that matters — showing the room on the map.
 */
export function NextLessonCard({ pick, place, onShow }: NextLessonProps) {
  const theme = useTheme();
  const card = sheetPalette(theme.isDark).card;
  const list = nativeListColors(theme.isDark);
  const { lesson, when, minutes } = pick;
  const name = [lesson.code, lesson.title].filter(Boolean).join(" ") || "Oppitunti";
  const soon = when === "next" && minutes <= 60;

  return (
    <View style={[styles.card, { backgroundColor: card }]}>
      <View style={styles.lessonRow}>
        <PlaceDisc
          glyph={{ ios: "graduationcap.fill", android: "school" }}
          fill={theme.accent}
          tint={theme.map.pinRing}
          size={44}
        />
        <View style={styles.flex}>
          <Text style={[styles.overline, { color: list.secondaryLabel }]}>
            {when === "now" ? "Nyt" : "Seuraavaksi"}
          </Text>
          <Text style={[styles.lessonTitle, { color: list.label }]} numberOfLines={1}>
            {name}
          </Text>
          {place ? (
            <Text style={[styles.secondary, { color: list.secondaryLabel }]} numberOfLines={1}>
              {place}
            </Text>
          ) : null}
        </View>
        <View style={styles.timeColumn}>
          <Text style={[styles.time, { color: list.label }]}>
            {finnishTime(when === "now" ? lesson.end : lesson.start)}
          </Text>
          <Text
            style={[
              styles.timeCaption,
              { color: soon ? theme.map.soon : list.secondaryLabel },
            ]}
          >
            {when === "now" ? "päättyy" : soon ? countdown(minutes) : "alkaa"}
          </Text>
        </View>
      </View>
      {onShow ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Näytä ${place || name} kartalla`}
          onPress={onShow}
          style={({ pressed }) => [
            styles.showButton,
            { backgroundColor: theme.accent },
            pressed && styles.pressed,
          ]}
        >
          <PlatformSymbol
            ios="location.fill"
            android="near_me"
            size={15}
            tintColor={theme.map.pinRing}
          />
          <Text style={[styles.showText, { color: theme.map.pinRing }]}>
            Näytä kartalla
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The canteen queue as a row of the sheet: how busy it is, and its menu behind a tap. */
export function CanteenRow({
  status,
  onPress,
}: {
  status: QueueStatus;
  onPress: () => void;
}) {
  const theme = useTheme();
  const card = sheetPalette(theme.isDark).card;
  const list = nativeListColors(theme.isDark);
  const open = status.reporting_open;
  const level = open ? status.status_level : null;
  const elapsed = formatElapsedSince(status.status_observed_at);
  const subtitle = !open
    ? `Jonoa seurataan ${formatReportingWindow(status)}`
    : elapsed && !status.status_is_stale
      ? `Päivitetty ${elapsed}`
      : "Ei tuoreita ilmoituksia";
  const levelText = level == null ? null : `Jono ${getQueueLabel(level).toLocaleLowerCase("fi-FI")}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ruokala. ${levelText ?? subtitle}. Avaa jono ja ruokalista.`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        styles.canteenRow,
        { backgroundColor: pressed ? list.highlight : card },
      ]}
    >
      <PlaceDisc
        glyph={{ ios: "fork.knife", android: "restaurant" }}
        fill={level == null ? theme.map.placeLift : getQueueColor(level)}
        tint={theme.map.pinRing}
        size={36}
      />
      <View style={styles.flex}>
        <Text style={[styles.rowTitle, { color: list.label }]}>Ruokala</Text>
        <Text style={[styles.secondary, { color: list.secondaryLabel }]} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      {levelText ? (
        <Text style={[styles.level, { color: getQueueColor(level) }]}>{levelText}</Text>
      ) : null}
      <PlatformSymbol
        ios="chevron.right"
        android="chevron_right"
        size={13}
        weight="semibold"
        tintColor={list.tertiaryLabel}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  disc: { alignItems: "center", justifyContent: "center" },
  card: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 16,
    borderCurve: "continuous",
    padding: 14,
  },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  lessonRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  overline: { ...fonts.medium, fontSize: 13 },
  lessonTitle: { ...fonts.semiBold, fontSize: 17, marginTop: 1 },
  secondary: { ...fonts.regular, fontSize: 14, marginTop: 1 },
  timeColumn: { alignItems: "flex-end" },
  time: { ...fonts.bold, fontSize: 22, fontVariant: ["tabular-nums"] },
  timeCaption: { ...fonts.semiBold, fontSize: 13 },
  showButton: {
    marginTop: 12,
    height: 44,
    borderRadius: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  showText: { ...fonts.semiBold, fontSize: 17 },
  canteenRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  rowTitle: { ...fonts.regular, fontSize: 17 },
  level: { ...fonts.semiBold, fontSize: 15 },
});
