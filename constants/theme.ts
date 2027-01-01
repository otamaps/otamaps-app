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
  /**
   * A lesson that is over, and the text on it at 4.5:1. Grey rather than the
   * lesson's own colours faded: fading took the text down with the fill, to
   * about 2:1.
   */
  pastLesson: "#E6E6EB",
  pastLessonDark: "#2A2B2F",
  pastLessonText: "#626267",
  pastLessonTextDark: "#94949A",
  nowLine: "#FF3B30",
  nowLineDark: "#FF453A",

  /**
   * The fill of a control that floats over the map on Android, in place of
   * the glass that iOS has. Opaque: the lines of the map showed through a
   * thinner one, and so did its own shadow. The colours are what the blur
   * that was here came out as over an ordinary floor.
   */
  mapControl: "#F3F4F5",
  mapControlDark: "#2B2C2F",

  /**
   * The ripple under a finger on Android, over a card and over a filled
   * button alike. Android's own strengths for the two themes.
   */
  ripple: "rgba(0,0,0,0.12)",
  rippleDark: "rgba(255,255,255,0.16)",

  /** Dims the whole screen behind a question that has to be answered first. */
  scrim: "rgba(0,0,0,0.42)",

  /** Titles and anything the eye should land on first. */
  text: "#222",
  /** Supporting copy that still needs to be read. */
  textSecondary: "#666",
  /**
   * The same role on a dark surface. Not the light value, which disappears
   * against `bgDark`; this is the one `sheet.textSecondaryDark` already uses.
   */
  textSecondaryDark: "#AEB4BE",
  /**
   * Labels, metadata, timestamps. The lightest grey that still reads at 4.5:1
   * on `bg`; the #888 that was here came to 3.2:1.
   */
  textMuted: "#6C6C71",
  /** The same role on a dark surface, at 4.5:1 on `cardDark` and up. */
  textMutedDark: "#94949A",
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

/** The indoor map's colours: floors by kind of room, walls, labels and pins. */
export type MapColours = {
  /** The land round the school, or `null` to leave MapTiler's own colours. */
  basemap: { ground: string; greenery: string; path: string } | null;
  /** Other buildings, and the parts of this one that a floor does not reach. */
  buildings: string;
  /**
   * What the building is dimmed with, and how much of it. The colours below
   * have it mixed in. One picked by hand in the editor gets it on the map.
   */
  night: { colour: string; share: number };
  /**
   * The floor of a room that is not listed under `floors`, and of a WC. The
   * others are the tiles behind the place glyphs in the search sheet.
   */
  classroom: string;
  open: string;
  wcFloor: string;
  wc: string;
  lift: string;
  food: string;
  library: string;
  office: string;
  sport: string;
  storage: string;
  /** The thin line round each room's floor, so rooms read where a wall is missing. */
  roomEdge: string;
  /**
   * Walls. A shade darker than the rooms either side of them: seen from
   * straight above there is no shading to tell a pale wall from a pale floor.
   */
  wall: string;
  /** The side of the slab the building stands on, seen along its near edge. */
  plinth: string;
  furniture: string;
  stairs: string;
  /**
   * The floors as they are in the school, corridors and rooms: stone on 1,
   * then a carpet in a colour of its own on each floor above. Paler
   * than they are, so that room numbers and the blue of your lesson stand out:
   * in the colours of a photo floor 1 was far too dark. A floor that is not
   * listed gets `open` and `classroom`.
   */
  floors: Partial<Record<number, { hall: string; room: string }>>;
  /** The orange carpet in the corridors in the west of floor 1. As pale as the floors, for the same reason. */
  orangeCarpet: string;
  /** The bare floor of the bike storage on floor 0. Paler than it is, like the other floors. */
  concrete: string;
  /** The same carpet in the classrooms there, a little darker, as rooms are on every floor. */
  orangeCarpetRoom: string;
  /**
   * Liikuntasali's grey-blue floor and the lines on it, one colour for each
   * kind of court. The floor is as dark as in the photo it is from. The lines
   * are paler than there, or so many of them would shout. Those of the big one
   * for basketball are as white as the tables.
   */
  sportsFloor: string;
  courtBasketball: string;
  courtBadminton: string;
  courtVolleyball: string;
  /** The spiral staircase up to Yrityskylä, and the front edge of each step there and on the stairs by the studio. */
  spiralStep: string;
  stepEdge: string;
  /** Yrityskylä's railings, and what Studio's green screen hangs from. */
  metal: string;
  greenScreen: string;
  /** The lockers in the hallway by the studio on floor 1, and the faint lines between their doors. */
  redLocker: string;
  redLockerEdge: string;
  /** Piazza's wood: the floor, the lowest step of its pit, and the dark gap under each step. */
  wood: string;
  woodDeep: string;
  woodEdge: string;
  /** The white columns round Piazza, and the edge of the balcony above it. */
  column: string;
  /** The tables round Piazza and the white chairs, and the two other colours the chairs are mixed in. */
  table: string;
  chairRed: string;
  chairOrange: string;
  /** The chairs on floor 2: half in the yellow of the lockers, a little duller as it is fabric, and half grey. */
  chairYellow: string;
  chairGrey: string;
  /** The sofas on floor 2. */
  sofa: string;
  /** The lockers on floor 2, and the faint lines between their doors. */
  locker: string;
  lockerEdge: string;
  /** Mixed into the colour of the floor for the shadow under Piazza's staircases and tables. */
  stairShade: string;
  /** Otasali, a black-box theatre, and its label: the usual one is as dark as the room. */
  theatre: string;
  /** Its curtains and the backs of its seats, the steps under them, what is on its control desk, and its seats. */
  theatreDark: string;
  theatreStep: string;
  theatreStepEdge: string;
  theatreMixer: string;
  theatreScreen: string;
  seatPlum: string;
  seatRed: string;
  seatOrange: string;
  /** Studio's grey carpet, paler than in the photo like every other floor. */
  studioFloor: string;
  /** The brick red floor of the Helmet library, paler than in the photos for the same reason. */
  helmetFloor: string;
  /** The cloth of the pool table by the main entrance. */
  poolCloth: string;
  /**
   * The small people in line at Ruokalinjasto. Muted, as the queue's own
   * colour under them is what tells how long it is.
   */
  people: {
    skins: [string, string, string];
    hairs: [string, string, string];
    shirts: [string, string, string, string, string];
    trousers: string;
    backpack: string;
  };
  /** The curtains of room 1519, and every other fold of them. */
  curtain: string;
  curtainFold: string;
  /** The curtains of 3145, 3146 and 3225, and every other fold of them. */
  greenCurtain: string;
  greenCurtainFold: string;
  /** The coat shelves on floor 3, outside and inside. Its wall bars are as dark as the inside. */
  coatShelf: string;
  coatShelfInside: string;
  /** The sofas in the hallway beside Otasali and in Temenurkka, a little green as in the photos. */
  greySofa: string;
  labelOnTheatre: string;
  /** The room of your lesson and the one you opened: its floor, and its outline and name. Your own dot too. */
  lesson: string;
  accent: string;
  /** Room numbers and names, and the halo that keeps them legible over walls. */
  label: string;
  labelSecondary: string;
  labelHalo: string;
  /** The ring round your dot and your friends' pins: white in both modes, as in Find My. */
  pinRing: string;
  /** The soft shadow under a pin. */
  pinShadow: string;
  /**
   * Place glyphs on the search shortcuts and in the sheet, in the hues of
   * the map's own badges (`assets/map/`): blue WC, orange food, purple
   * library, green staff.
   */
  placeWc: string;
  placeFood: string;
  placeLibrary: string;
  placeStaff: string;
  placeHealth: string;
  placeSport: string;
  placeLift: string;
  /** A room in use, and a free one, on the room card. */
  busy: string;
  free: string;
  /** A lesson that starts within the hour. */
  soon: string;
};

/**
 * The map, the same at any hour.
 *
 * Pale category tints rather than one colour per room: the map should read as
 * a building first, and a tint only says what kind of room it is. Hues follow
 * the place icons in search — blue WC, orange food, purple library, green
 * staff.
 *
 * In dark mode the school is a lit building at night: the same colours,
 * dimmed a little, on dark ground. Floors as dark as the ground were tried
 * first. Floor 1 could not be told from the land round it, and the yellow
 * carpet of floor 2 turned a muddy green.
 */
export const mapColors: { light: MapColours; dark: MapColours } = {
  light: {
    basemap: null,
    buildings: "#FAFBFC",
    night: { colour: "#000000", share: 0 },
    classroom: "#EEF1F5",
    open: "#FAFBFC",
    wc: "#DCE9FC",
    wcFloor: "#DCE9FC",
    lift: "#E4E6EA",
    food: "#FCEEDA",
    library: "#EFE6F9",
    office: "#E5F2E8",
    sport: "#E1F1F5",
    storage: "#E7E8EB",
    roomEdge: "#C9D0DB",
    wall: "#CBD3DE",
    plinth: "#B4BCC8",
    furniture: "#DCE1E8",
    stairs: "#E0E3E9",
    floors: {
      1: { hall: "#E5E5E2", room: "#D9DBDE" },
      2: { hall: "#FCF5DC", room: "#F6ECC6" },
      3: { hall: "#EEF6E8", room: "#E0EDD6" },
      // Nobody could say for certain; grey until someone looks.
      4: { hall: "#EFF0F2", room: "#E3E5E9" },
    },
    orangeCarpet: "#FBE2CE",
    concrete: "#E6E2DA",
    orangeCarpetRoom: "#F6D2B6",
    sportsFloor: "#728C9F",
    courtBasketball: "#F3CD82",
    courtBadminton: "#8CC096",
    courtVolleyball: "#E08C8B",
    spiralStep: "#A7AFBB",
    stepEdge: "#4F5661",
    metal: "#8993A1",
    greenScreen: "#35B24A",
    redLocker: "#CF4E46",
    redLockerEdge: "#BF443D",
    wood: "#E8CDA6",
    woodDeep: "#C49A66",
    woodEdge: "#6B4A2A",
    column: "#FFFFFF",
    table: "#FFFFFF",
    chairRed: "#B9473F",
    chairOrange: "#E07F4F",
    chairYellow: "#E6B73F",
    chairGrey: "#A3A7AC",
    sofa: "#CFCFCD",
    locker: "#F2C03D",
    lockerEdge: "#E3B236",
    stairShade: "#000000",
    theatre: "#484B51",
    theatreDark: "#2B2D32",
    theatreStep: "#3C3F45",
    theatreStepEdge: "#6A6E76",
    theatreMixer: "#A9AEB8",
    theatreScreen: "#8DB9F0",
    seatPlum: "#8C2B52",
    seatRed: "#CF3A3C",
    seatOrange: "#E8682E",
    studioFloor: "#AEAFB1",
    helmetFloor: "#E6C2B5",
    poolCloth: "#3F9A68",
    people: {
      skins: ["#F0C9A8", "#C98F67", "#7D5238"],
      hairs: ["#3A2C25", "#8A5A34", "#D9B36C"],
      shirts: ["#5B8DB8", "#C96A5B", "#E2B45C", "#6FA287", "#F1F2F4"],
      trousers: "#4A5468",
      backpack: "#39404E",
    },
    curtain: "#B3202E",
    curtainFold: "#8E1825",
    greenCurtain: "#61AE5B",
    greenCurtainFold: "#4C9449",
    coatShelf: "#A3A877",
    coatShelfInside: "#7E845A",
    greySofa: "#7B8483",
    labelOnTheatre: "#F4F5F7",
    lesson: "#E1EBFE",
    accent: "#3478F5",
    label: "#3F4651",
    labelSecondary: "#737B87",
    labelHalo: "#FFFFFF",
    pinRing: "#FFFFFF",
    pinShadow: "rgba(0,0,0,0.28)",
    placeWc: "#0A84FF",
    placeFood: "#FF9500",
    placeLibrary: "#AF52DE",
    placeStaff: "#34C759",
    placeHealth: "#FF3B30",
    placeSport: "#30B0C7",
    placeLift: "#8E8E93",
    busy: "#E0352B",
    free: "#248A3D",
    soon: "#C93400",
  },
  dark: {
    basemap: { ground: "#15181E", greenery: "#18221C", path: "#2B3038" },
    buildings: "#262A32",
    night: { colour: "#1A1E27", share: 0.25 },
    classroom: "#B9BCC2",
    open: "#C2C4C7",
    wc: "#22344C",
    wcFloor: "#ACB6C7",
    lift: "#35383E",
    food: "#3D3121",
    library: "#352B4B",
    office: "#243829",
    sport: "#1F363C",
    storage: "#B4B6BA",
    roomEdge: "#9DA4AE",
    wall: "#9FA6B0",
    plinth: "#4A505C",
    furniture: "#ACB0B8",
    stairs: "#AFB2B9",
    floors: {
      1: { hall: "#B2B3B3", room: "#A9ACB0" },
      2: { hall: "#C4BFAF", room: "#BFB99E" },
      3: { hall: "#B9C0B8", room: "#AFB9AA" },
      4: { hall: "#BABCBF", room: "#B1B3B9" },
    },
    orangeCarpet: "#C4B0A2",
    concrete: "#B1AEA7",
    orangeCarpetRoom: "#BFA590",
    sportsFloor: "#5A6F7E",
    courtBasketball: "#BFA167",
    courtBadminton: "#6E9776",
    courtVolleyball: "#B06E6E",
    spiralStep: "#848B96",
    stepEdge: "#424852",
    metal: "#707885",
    greenScreen: "#2C8C3C",
    redLocker: "#A2413C",
    redLockerEdge: "#963A35",
    wood: "#B5A186",
    woodDeep: "#9A7B56",
    woodEdge: "#573F29",
    column: "#C6C7C9",
    table: "#C6C7C9",
    chairRed: "#913D39",
    chairOrange: "#AF6745",
    chairYellow: "#B39139",
    chairGrey: "#7F8388",
    sofa: "#A2A3A4",
    locker: "#BC9838",
    lockerEdge: "#B18D32",
    stairShade: "#000000",
    theatre: "#3D4047",
    theatreDark: "#27292F",
    theatreStep: "#34373E",
    theatreStepEdge: "#565A62",
    theatreMixer: "#858A94",
    theatreScreen: "#8DB9F0",
    seatPlum: "#702847",
    seatRed: "#A23337",
    seatOrange: "#B4562C",
    studioFloor: "#828386",
    helmetFloor: "#B39992",
    poolCloth: "#357D56",
    people: {
      skins: ["#C4A48B", "#A17455", "#664531"],
      hairs: ["#30251F", "#6F4A2D", "#AE9059"],
      shirts: ["#4B7497", "#A3584D", "#B8934D", "#5B856F", "#C4C6C9"],
      trousers: "#3C4454",
      backpack: "#2E343F",
    },
    curtain: "#8D202C",
    curtainFold: "#711A26",
    greenCurtain: "#4F8A4E",
    greenCurtainFold: "#407640",
    coatShelf: "#818663",
    coatShelfInside: "#656A4D",
    greySofa: "#626968",
    labelOnTheatre: "#E4E7EB",
    lesson: "#9DB7E8",
    accent: "#1F57BD",
    label: "#1E2229",
    labelSecondary: "#4A515C",
    labelHalo: "#BBBCC0",
    pinRing: "#FFFFFF",
    pinShadow: "rgba(0,0,0,0.5)",
    placeWc: "#0A84FF",
    placeFood: "#FF9F0A",
    placeLibrary: "#BF5AF2",
    placeStaff: "#30D158",
    placeHealth: "#FF453A",
    placeSport: "#40C8E0",
    placeLift: "#98989D",
    busy: "#FF6961",
    free: "#30D158",
    soon: "#FF9F0A",
  },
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
