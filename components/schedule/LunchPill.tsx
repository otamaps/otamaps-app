import { PlatformSymbol } from "@/components/PlatformSymbol";
import { AppText, useTheme } from "@/components/ui";
import { fonts } from "@/constants/typography";
import { StyleSheet, Text, View } from "react-native";

/**
 * "Lounas 11:00–11:30" under a lesson whose span holds the lunch break —
 * the same capsule wherever a timetable shows one: the Wilma tab's day card,
 * the schedule, a friend's day, a free period on the timetable grid. Its
 * colours are the theme's `lunchFill` and `lunchText`.
 */
export function LunchPill({
  start,
  end,
  size = "full",
}: {
  start: string;
  end: string;
  /**
   * Unused: the colours now come from the theme. Kept optional so the
   * callers that still pass it need no change.
   */
  isDark?: boolean;
  /**
   * How much fits: "Lounas" and both times; the times alone, for a narrow
   * timetable column; or the fork and knife alone, for the narrowest.
   */
  size?: "full" | "times" | "icon";
}) {
  const theme = useTheme();
  return (
    <View
      // `accessible`, or the label on a plain View is never read; in the
      // "icon" size there is no text for a screen reader to fall back on.
      accessible
      accessibilityLabel={`Lounas ${start}–${end}`}
      style={[styles.pill, size !== "full" && styles.compact, { backgroundColor: theme.lunchFill }]}
    >
      <PlatformSymbol ios="fork.knife" android="restaurant" size={10} tintColor={theme.lunchText} />
      {size === "icon" ? null : size === "times" ? (
        <AppText variant="micro" color="lunchText" numberOfLines={1} style={styles.times}>
          {`${start}–${end}`}
        </AppText>
      ) : (
        <Text numberOfLines={1} style={[styles.text, { color: theme.lunchText }]}>
          {`Lounas ${start}–${end}`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 5,
  },
  compact: { paddingHorizontal: 5, paddingVertical: 2, gap: 3, marginTop: 3 },
  text: { ...fonts.medium, fontSize: 12 },
  times: { fontVariant: ["tabular-nums"] },
});
