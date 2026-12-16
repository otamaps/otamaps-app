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
  /** A lesson's time, room and teacher on `event`: the accent at 4.5:1. */
  eventMuted: "#2C65CE",
  eventMutedDark: "#56A5FF",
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
  /**
   * The current-time line across the timetable. systemRed, as Calendar
   * draws it: in the accent it was lost against the blue lesson blocks it
   * crosses. A marker of time, not the destructive `danger` role.
   */
  /**
   * A small pill on a solid accent or palkki fill, such as the room on the
   * current lesson: white at low strength, the fill showing through.
   */
  onSolidTint: "rgba(255,255,255,0.22)",
  nowLine: "#FF3B30",
  nowLineDark: "#FF453A",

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

/** One palkki's colours on the timetable grid. */
export type PalkkiColour = {
  /** The block's leading edge: the system colour itself. */
  edge: string;
  /** The block's fill: the colour blended over the page, 15% light, 26% dark. */
  fill: string;
  /** The block's text on `fill`, at 7:1 contrast or better. */
  text: string;
  /**
   * The block's quieter lines (time, room, teacher) on `fill`: the lightest
   * shade of `edge` that still reads at 4.5:1, so they stay in the block's
   * colour rather than a neutral grey.
   */
  muted: string;
  /** The current lesson's fill, dark enough for white text at 4.5:1. */
  solid: string;
};

/**
 * A colour for each palkki (the timetable slot a course takes), so the
 * courses of a week tell apart at a glance and the same slot keeps its
 * colour from one period to the next, as Calendar colours a calendar.
 * Apple's system colours, in an order that keeps neighbouring numbers far
 * apart. Yellow is left out because it is lunch's, and red because it is
 * the current-time line's. Palkki 10 and up wrap round to the start.
 *
 * Generated with each shade checked for contrast; change one by changing
 * its edge and working the other three out the same way.
 */
export const palkkiColors: { light: PalkkiColour[]; dark: PalkkiColour[] } = {
  light: [
  { edge: "#007AFF", fill: "#D9EBFF", text: "#003773", muted: "#0065D4", solid: "#006FE8" }, // blue
  { edge: "#FF9500", fill: "#FFEFD9", text: "#734300", muted: "#A15E00", solid: "#AB6400" }, // orange
  { edge: "#34C759", fill: "#E1F7E6", text: "#175A28", muted: "#217D38", solid: "#23853C" }, // green
  { edge: "#AF52DE", fill: "#F3E5FA", text: "#4F2564", muted: "#9345BA", solid: "#A54DD1" }, // purple
  { edge: "#32ADE6", fill: "#E0F3FB", text: "#174E68", muted: "#21749A", solid: "#247EA8" }, // teal
  { edge: "#FF2D55", fill: "#FFE0E6", text: "#731426", muted: "#C72342", solid: "#E0284B" }, // pink
  { edge: "#5856D6", fill: "#E6E6F9", text: "#282760", muted: "#5856D6", solid: "#5856D6" }, // indigo
  { edge: "#A2845E", fill: "#F1EDE7", text: "#493B2A", muted: "#7E6749", solid: "#8A7050" }, // brown
  { edge: "#00C7BE", fill: "#D9F7F5", text: "#005A56", muted: "#007B76", solid: "#007F7A" }, // mint
  ],
  dark: [
  { edge: "#0A84FF", fill: "#143556", text: "#C2E0FF", muted: "#409FFF", solid: "#0974E0" }, // blue
  { edge: "#FF9F0A", fill: "#543C17", text: "#FFE7C2", muted: "#FF9F0A", solid: "#A36606" }, // orange
  { edge: "#30D158", fill: "#1E492B", text: "#CBF4D5", muted: "#30D158", solid: "#1F8638" }, // green
  { edge: "#BF5AF2", fill: "#432A53", text: "#EFD6FC", muted: "#CC7BF5", solid: "#A24CCE" }, // purple
  { edge: "#64D2FF", fill: "#2C4956", text: "#D8F4FF", muted: "#64D2FF", solid: "#3A7A94" }, // teal
  { edge: "#FF375F", fill: "#54212D", text: "#FFCDD7", muted: "#FF6382", solid: "#D92F51" }, // pink
  { edge: "#5E5CE6", fill: "#2A2A50", text: "#D7D6F9", muted: "#8D8BED", solid: "#5E5CE6" }, // indigo
  { edge: "#AC8E68", fill: "#3E372F", text: "#EAE3D9", muted: "#B79D7C", solid: "#887052" }, // brown
  { edge: "#63E6E2", fill: "#2C4E4F", text: "#D8F9F8", muted: "#63E6E2", solid: "#367E7C" }, // mint
  ],
};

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
