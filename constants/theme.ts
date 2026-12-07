/**
 * Shared visual tokens.
 *
 * Screens are being migrated onto these as they are touched, so a literal
 * colour still sitting in a StyleSheet is simply one that has not been moved
 * yet — not a deliberate exception. Prefer adding a token here over inventing
 * another near-duplicate hex.
 */

export const colors = {
  /** The one accent. Anything tappable, selected, or in progress uses it. */
  accent: "#3478F5",
  /** The same accent on a dark surface, where the light one goes muddy. */
  accentDark: "#51A2FF",
  /** Fill behind an accent icon or a quiet accent button. */
  accentTint: "#EEF4FF",
  accentTintDark: "#51A2FF1F",
  /**
   * A lesson block on the timetable grid: the accent already blended over
   * the page (about 15% light, 26% dark), as Apple Calendar fills an event.
   * Opaque on purpose. The earlier see-through tint over an ultra-thin blur
   * went grey-slate in dark mode, let the hour lines run through every block
   * on Android, and cost a blur view per lesson; a solid fill hides the
   * lines the same way on both platforms.
   */
  event: "#E1EBFE",
  eventDark: "#233A57",
  /** A lesson's title on `event`: a deep accent that reads on the pale fill. */
  eventText: "#1D4FA8",
  eventTextDark: "#CFE3FF",
  /**
   * The lunch break — iOS's systemYellow at about 22% over the page,
   * pre-blended so it stays yellow when it sits on a lesson block instead of
   * mixing with the blue into olive. The text is a deeper shade so it stays
   * legible in light mode.
   */
  lunchFill: "#FFF4C7",
  lunchFillDark: "#463F18",
  lunchText: "#8A6100",
  lunchTextDark: "#FFD60A",
  /**
   * The faint wash over a day with no school on it — a weekend in the
   * timetable — so it reads as a different kind of day at a glance without
   * competing with the lessons on the days around it.
   */
  offDay: "rgba(0,0,0,0.035)",
  offDayDark: "rgba(255,255,255,0.045)",

  /** Titles and anything the eye should land on first. */
  text: "#222",
  /** Supporting copy that still needs to be read. */
  textSecondary: "#666",
  /**
   * The same role on a dark surface. Not the light value, which disappears
   * against `bgDark`; this is the one `sheet.textSecondaryDark` already uses.
   */
  textSecondaryDark: "#AEB4BE",
  /** Labels, metadata, timestamps. */
  textMuted: "#888",
  /** Text that is present but not meant to compete. */
  textFaint: "#AAA",
  /**
   * Faint on a dark surface goes *darker*, not lighter — the same inversion
   * `placeholderDark` documents. A lighter grey here would outrank the
   * secondary text it is meant to sit beneath.
   */
  textFaintDark: "#666",
  textOnDark: "#fff",

  /**
   * Input placeholders. Not simply `textFaint` in both themes: on a dark
   * field the faint grey reads as filled-in text, so the dark variant goes
   * *darker* rather than lighter.
   */
  placeholder: "#AAA",
  placeholderDark: "#777",

  /** Page background behind the cards — iOS's own grouped-content grey. */
  bg: "#F2F2F6",
  bgDark: "#18191B",
  /**
   * The page background for a full-bleed screen — one whose rows run edge to
   * edge instead of sitting on cards. Light mode goes white so the rows have
   * nothing to sit against; dark mode stays `bgDark`, which the rows are
   * already lighter than. 15 screens use this pairing.
   */
  bgFlat: "#fff",
  /** A card, row, or header sitting on `bg`. */
  card: "#fff",
  cardDark: "#232427",

  border: "#eee",
  borderDark: "#333",

  /** Destructive actions — removing, blocking, reporting. */
  danger: "#D92D20",
  /**
   * The fill and edge of a block that carries `danger` text or a `danger`
   * glyph, such as an error banner or a reject button. A pair rather than
   * the pale light value alone: that pastel pink showed as a bright box on
   * the dark grouped page.
   */
  dangerTint: "#FEF3F2",
  dangerTintDark: "#3A1E1C",
  dangerBorder: "#FEE4E2",
  dangerBorderDark: "#5C2924",
} as const;

/**
 * Bottom sheets.
 *
 * Every sheet in the app — the map sheet, room, friend, day picker and the
 * canteen queue — is built from these, so they read as one component rather
 * than five that happen to slide up from the bottom. Pair with
 * `sheetChrome`/`sheetPalette` in `components/sheets/sheetTheme`.
 */
export const sheet = {
  /** The sheet's own surface. Cards sit on it; flat lists sit directly on it. */
  surface: "#F7F8FA",
  surfaceDark: "#16181C",
  /** A card, row or state block sitting on `surface`. */
  card: "#FFFFFF",
  cardDark: "#202226",
  /** The grab handle. */
  handle: "#C6CBD3",
  handleDark: "#626874",
  /**
   * A hairline along the sheet's top edge, dark mode only: the surface is
   * close enough to the dimmed page behind it that the two otherwise blend.
   */
  edgeDark: "#3A3D42",
  text: "#14171C",
  textDark: "#F5F7FA",
  textSecondary: "#657080",
  textSecondaryDark: "#AEB4BE",
  /** Corner radius of the sheet itself, not of the cards inside it. */
  radius: 21,
} as const;

export const radii = {
  sm: 8,
  md: 10,
  lg: 12,
  xl: 16,
  pill: 999,
} as const;

/**
 * Fills for the rounded glyph at the head of a settings row.
 *
 * One value each rather than a light/dark pair: iOS holds these steady
 * across both schemes and puts a white glyph on them, so the tile stays
 * recognisable as the same thing in either.
 *
 * These are the system's own values, which is what makes the pattern read:
 * iOS picks them bright and fully saturated, not the muted end of a ramp.
 * The schedule's lunch chip is a pale `#FEF3C7` for the opposite reason —
 * dark text sits on it, where a tile carries a white glyph.
 */
export const tint = {
  /** Lunch. systemOrange, the warm end of the schedule's amber. */
  lunch: "#FF9500",
  /** Queue and canteen state. systemMint. */
  queue: "#00C7BE",
  // The Wilma destinations, in the iOS dropdown and on Android's "more" page.
  // Named by destination rather than by hue, so a destination can change
  // colour here without its neighbours following.
  /** The day's timetable. systemBlue. */
  timetable: "#007AFF",
  /** Grades. systemPurple. */
  grades: "#AF52DE",
  /** Attendance marks. systemOrange, as lunch. */
  attendance: "#FF9500",
  /** Courses and assignments. systemBlue. */
  coursework: "#007AFF",
  /** Course selections. systemIndigo. */
  courseSelections: "#5856D6",
  /** Past exams. systemRed. A tile fill, not the destructive `danger` role. */
  exams: "#FF3B30",
  /** School news. systemRed. */
  news: "#FF3B30",
  /** Teachers and staff. systemGreen. */
  people: "#34C759",
  /** Room timetables. systemOrange. */
  rooms: "#FF9500",
} as const;

/**
 * The default colour for a person who has not picked one. Deliberately not
 * `accent`: it identifies a user, and reusing the accent would make every
 * default avatar read as a piece of app chrome.
 */
export const DEFAULT_USER_COLOR = "#2b7fff";
