import { GlassSurface } from "@/components/map/GlassSurface";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import { AppText, RowIcon, useTheme } from "@/components/ui";
import { BAR_HEIGHT } from "@/components/ui/nativeHeader";
import { tint } from "@/constants/theme";
import { fonts } from "@/constants/typography";
import { router, usePathname } from "expo-router";
import { useEffect, useState, type ComponentProps } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WILMA_DESTINATIONS, WILMA_SECTIONS } from "./wilmaDestinations";

/** How long the glass takes to dematerialise before the modal goes. */
const CLOSE_MS = 160;
/**
 * The panel's corner and the gap between it and the rows inside. A row's
 * highlight is rounded by the difference, so its corners run parallel to
 * the panel's rather than bulging into them.
 */
const PANEL_RADIUS = 24;
const PANEL_INSET = 8;

/**
 * The "Wilma ⌄" button at the leading end of the Wilma tab's bar. A React
 * view rather than a native bar item: a native item with both a title and an
 * image shows only the image, and the chevron is what says this opens a list.
 * iOS 26 puts a custom bar view in the shared glass capsule by itself.
 */
export function WilmaMenuButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  // Names the page on screen, as a picker shows its current choice, so the
  // button says where you are as well as where else you can go. It once said
  // "Wilma" on every page, as the large title under it has the name too, and
  // read as a title that had failed to change.
  const label = pageTitle(usePathname());
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, vaihda Wilman sivua`}
      hitSlop={8}
      style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
    >
      <AppText variant="rowTitle" numberOfLines={1} style={[fonts.semiBold, styles.triggerLabel]}>
        {label}
      </AppText>
      <PlatformSymbol ios="chevron.down" android="expand_more" size={13} tintColor={theme.text} />
    </Pressable>
  );
}

/** The timetable, which heads the list as the tab's home page. */
const TODAY = {
  path: "/home",
  title: "Lukujärjestys",
  ios: "calendar.day.timeline.left",
  android: "today",
  color: tint.timetable,
} as const;

/** The dropdown's name for the tab page at `path`. */
function pageTitle(path: string): string {
  if (path === TODAY.path) return TODAY.title;
  return WILMA_DESTINATIONS.find((d) => inTab(d.path) === path)?.title ?? "Wilma";
}

/** Where a destination lives inside the tab, rather than pushed over it. */
function inTab(path: string): string {
  return path.replace(/^\/wilma\//, "/home/");
}

/**
 * The Wilma tab's pages as a dropdown hanging from the bar: a glass panel
 * of the day view and the same destinations the Android page lists, in the
 * same two sections, the page on screen marked.
 *
 * The timetable stays at the bottom of the tab's stack, and at most one page
 * sits on it: picking a page from the timetable pushes it, picking one from
 * another page replaces that page, and picking the timetable pops back to it.
 * So the tab never builds a back stack of its own pages (see the tab's
 * `_layout.tsx`), and the timetable keeps its state — the day, the scroll,
 * the session — rather than being mounted again and reloaded each time.
 *
 * Drawn in a transparent `Modal` so it floats over whichever page is shown.
 * The glass is hidden with its own `visible` before the modal goes, never
 * by fading the modal, which would leave it blank (see `GlassSurface`).
 */
export function WilmaMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      // One frame mounted with the glass off, so it materialises rather
      // than appearing at full strength.
      const frame = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(frame);
    }
    setShown(false);
    const timer = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [open]);

  const current = usePathname();
  const go = (path: string) => {
    onClose();
    if (path === current) return;
    if (path === TODAY.path) router.dismissTo(TODAY.path);
    else if (current === TODAY.path) router.push(path as never);
    else router.replace(path as never);
  };

  const item = (entry: {
    path: string;
    title: string;
    ios: ComponentProps<typeof RowIcon>["ios"];
    android: ComponentProps<typeof RowIcon>["android"];
    color: string;
  }) => {
    const selected = entry.path === current;
    return (
      <Pressable
        key={entry.path}
        onPress={() => go(entry.path)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={entry.title}
        style={({ pressed }) => [
          styles.item,
          selected && { backgroundColor: theme.accentTint },
          pressed && { backgroundColor: theme.border },
        ]}
      >
        <RowIcon ios={entry.ios} android={entry.android} color={entry.color} />
        <AppText variant="rowTitle" numberOfLines={1} style={styles.itemText}>
          {entry.title}
        </AppText>
        {selected ? <PlatformSymbol ios="checkmark" android="check" size={14} tintColor={theme.accent} /> : null}
      </Pressable>
    );
  };

  // The panel hangs from the bar's button row. The menu is only drawn on iOS.
  const top = insets.top + BAR_HEIGHT;

  // Nothing at all while closed, rather than a hidden modal host kept around.
  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Sulje" />
      <View style={[styles.anchor, { top }]} pointerEvents="box-none">
        <GlassSurface radius={PANEL_RADIUS} visible={shown} solid={theme.card} style={styles.panel}>
          <ScrollView style={{ maxHeight: height - top - insets.bottom - 24 }} bounces={false}>
            {item(TODAY)}
            {WILMA_SECTIONS.map((section) => (
              <View key={section}>
                <View style={[styles.sectionRule, { backgroundColor: theme.border }]} />
                <AppText variant="caption" color="textMuted" style={styles.sectionTitle}>
                  {section.toUpperCase()}
                </AppText>
                {WILMA_DESTINATIONS.filter((d) => d.section === section).map((d) =>
                  item({ ...d, path: inTab(d.path) }),
                )}
              </View>
            ))}
          </ScrollView>
        </GlassSurface>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 36, maxWidth: 220 },
  triggerLabel: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  anchor: { position: "absolute", left: 12, right: 12, alignItems: "flex-start" },
  panel: { width: 270, padding: PANEL_INSET },
  sectionTitle: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 4, ...fonts.semiBold },
  sectionRule: { height: StyleSheet.hairlineWidth, marginHorizontal: 12, marginVertical: 8 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: PANEL_RADIUS - PANEL_INSET,
  },
  itemText: { flex: 1 },
});
