import {
  colors,
  mapColors,
  palkkiColors,
  type MapColours,
  type PalkkiColour,
} from "@/constants/theme";
import { useColorScheme } from "react-native";

/**
 * A colour scheme with the light/dark choice already made.
 *
 * Screens were resolving that choice themselves, once per styled element —
 * `styles.header` paired with `styles.headerDark`, selected by an
 * `isDark &&`. That is where most of the app's near-duplicate hexes came
 * from: every screen that needed a border picked its own grey, because there
 * was nowhere to look one up that already knew which mode it was in.
 *
 * Generalised from `sheetPalette` in `components/sheets/sheetTheme`, which
 * has done exactly this for sheets for a while.
 */
export type Palette = {
  /** Page background for a screen whose content sits on cards. */
  bg: string;
  /** Page background for a full-bleed screen whose rows run edge to edge. */
  bgFlat: string;
  /** A card or row sitting on either background. */
  card: string;

  /** Titles and anything the eye should land on first. */
  text: string;
  /** Supporting copy that still needs to be read. */
  textSecondary: string;
  /** Labels, metadata, timestamps. */
  textMuted: string;
  /** Present, but not meant to compete — chevrons, empty-state icons. */
  textFaint: string;

  border: string;
  /** Anything tappable, selected, or in progress. */
  accent: string;
  /** Fill behind an accent icon or a quiet accent button. */
  accentTint: string;
  placeholder: string;
  /** Dims the screen behind a question laid over it. */
  scrim: string;
  /** The fill of a control floating over the map, where there is no glass. */
  mapControl: string;
  /** Android's ripple; `Pressable` draws it. */
  ripple: string;
  /** The wash over a day with no school on it, such as a weekend. */
  offDay: string;
  /** The current-time line across the timetable. */
  nowLine: string;
  /** A small pill on a solid accent or palkki fill. */
  onSolidTint: string;
  /** A lesson block that is over, and the text on it. */
  pastLesson: string;
  pastLessonText: string;
  /** A lesson block on the timetable grid: opaque, the accent blended over the page. */
  event: string;
  /** A lesson's title on `event`. */
  eventText: string;
  /** A lesson's time, room and teacher on `event`. */
  eventMuted: string;
  /** A lesson block's colours by palkki, index 0 for palkki 1. */
  palkki: PalkkiColour[];
  /** The lunch break, opaque so it stays yellow on a lesson block. */
  lunchFill: string;
  /** Text and the fork icon on `lunchFill`. */
  lunchText: string;
  /** Destructive actions — removing, blocking, reporting. */
  danger: string;
  /** Fill behind `danger` text or a `danger` glyph: an error banner, a reject button. */
  dangerTint: string;
  /** The edge of a block filled with `dangerTint`. */
  dangerBorder: string;
  /** The indoor map's floors, walls, labels and pins. */
  map: MapColours;
};

const LIGHT: Palette = {
  bg: colors.bg,
  bgFlat: colors.bgFlat,
  card: colors.card,
  text: colors.text,
  textSecondary: colors.textSecondary,
  textMuted: colors.textMuted,
  textFaint: colors.textFaint,
  border: colors.border,
  accent: colors.accent,
  accentTint: colors.accentTint,
  placeholder: colors.placeholder,
  scrim: colors.scrim,
  mapControl: colors.mapControl,
  ripple: colors.ripple,
  offDay: colors.offDay,
  nowLine: colors.nowLine,
  onSolidTint: colors.onSolidTint,
  pastLesson: colors.pastLesson,
  pastLessonText: colors.pastLessonText,
  event: colors.event,
  eventText: colors.eventText,
  eventMuted: colors.eventMuted,
  palkki: palkkiColors.light,
  lunchFill: colors.lunchFill,
  lunchText: colors.lunchText,
  danger: colors.danger,
  dangerTint: colors.dangerTint,
  dangerBorder: colors.dangerBorder,
  map: mapColors.light,
};

const DARK: Palette = {
  bg: colors.bgDark,
  // A full-bleed screen has no lighter page colour to fall back to in dark
  // mode — the rows are what stand out, and they are already lighter.
  bgFlat: colors.bgDark,
  card: colors.cardDark,
  text: colors.textOnDark,
  textSecondary: colors.textSecondaryDark,
  textMuted: colors.textMutedDark,
  textFaint: colors.textFaintDark,
  border: colors.borderDark,
  accent: colors.accentDark,
  accentTint: colors.accentTintDark,
  placeholder: colors.placeholderDark,
  scrim: colors.scrim,
  mapControl: colors.mapControlDark,
  ripple: colors.rippleDark,
  offDay: colors.offDayDark,
  nowLine: colors.nowLineDark,
  onSolidTint: colors.onSolidTint,
  pastLesson: colors.pastLessonDark,
  pastLessonText: colors.pastLessonTextDark,
  event: colors.eventDark,
  eventText: colors.eventTextDark,
  eventMuted: colors.eventMutedDark,
  palkki: palkkiColors.dark,
  lunchFill: colors.lunchFillDark,
  lunchText: colors.lunchTextDark,
  danger: colors.danger,
  dangerTint: colors.dangerTintDark,
  dangerBorder: colors.dangerBorderDark,
  map: mapColors.dark,
};

export type Theme = Palette & { isDark: boolean };

/**
 * Built once per scheme rather than per render. A fresh object each time
 * would give every `useTheme` consumer a new dependency identity, defeating
 * the `useMemo`s and `StyleSheet` arrays the screens build from it.
 */
const LIGHT_THEME: Theme = { ...LIGHT, isDark: false };
const DARK_THEME: Theme = { ...DARK, isDark: true };

export function palette(isDark: boolean): Palette {
  return isDark ? DARK : LIGHT;
}

export function useTheme(): Theme {
  return useColorScheme() === "dark" ? DARK_THEME : LIGHT_THEME;
}

/**
 * The three page backgrounds a screen picks from, as palette keys.
 * Shared so `Screen` and `useNativeHeader` cannot drift apart on what
 * "flat" means.
 */
export const BACKGROUND_KEY = { page: "bg", flat: "bgFlat", card: "card" } as const;

export type Background = keyof typeof BACKGROUND_KEY;
