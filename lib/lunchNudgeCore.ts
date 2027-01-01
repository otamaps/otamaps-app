import { isVegan, type CanteenDayMenu } from "./canteenMenuCore";
import { formatLocalISO, getMondayOfWeek, parseLocalISO } from "./wilma/scheduleDates";

/** How often a student wants the coming lunches as a notification. */
export type LunchNudgeChoice = "weekly" | "daily" | "off";

/** Which of the food a student wants to be told about. */
export type LunchDiet = "all" | "vegetarian" | "vegan";

export type LunchNudge = {
  id: string;
  /** When it is shown, in milliseconds. */
  at: number;
  title: string;
  body: string;
  /** The first day it tells about, for the page a tap opens. */
  date: string;
};

/** True as long as nothing of it is sent to the server: see `lunchNudge.ts`. */
export const LUNCH_NUDGE_PRIVACY = "Valintasi tallennetaan vain tähän puhelimeen.";

/** Every one of these notifications, and none of the app's others. */
export const LUNCH_NUDGE_PREFIX = "lunch-";

/** Once a week on Sunday, with the week still ahead, or on the evening before each day. */
const HOUR = 17;
const MINUTE = 34;
export const LUNCH_NUDGE_TIMES = {
  weekly: `Sunnuntaisin klo ${HOUR}.${MINUTE}`,
  daily: `Edellisenä iltana klo ${HOUR}.${MINUTE}`,
};
/**
 * Before being asked, only someone who has not opened the app for a week gets
 * one, and after two that led to nothing they stop. Every opening plans them
 * anew, so a student who uses the app never sees one.
 */
const QUIET_MS = 7 * 24 * 60 * 60 * 1000;
const UNASKED_LIMIT = 2;
/** Of a week's dishes: what fits one glance. The page has the rest. */
const DISHES_SHOWN = 2;

/** The main dish of each line: the ordinary lunch, and the vegetarian one. */
export function mainDishes(day: CanteenDayMenu): { lunch: string | null; vegetarian: string | null } {
  const isVegetarian = (title: string) => /kasvis|vega/i.test(title);
  const dish = (vegetarian: boolean) =>
    day.sections.find((section) => isVegetarian(section.title) === vegetarian)?.meals[0]?.name ?? null;
  return { lunch: dish(false), vegetarian: dish(true) };
}

/**
 * A day's main dishes for one diet. The vegetarian line is not always vegan,
 * so for that the caterer's own mark on the dish decides.
 */
function dishesFor(day: CanteenDayMenu, diet: LunchDiet): string[] {
  if (diet === "vegan") {
    return day.sections.flatMap(({ meals }) => (meals[0] && isVegan(meals[0]) ? meals[0].name : []));
  }
  const { lunch, vegetarian } = mainDishes(day);
  return (diet === "vegetarian" ? [vegetarian] : [lunch, vegetarian]).filter((dish) => dish !== null);
}

/** Whether a vegan main dish of the day is served with something that is not. */
function hasOtherSides(day: CanteenDayMenu): boolean {
  return day.sections.some(({ meals }) => meals[0] && isVegan(meals[0]) && !meals.every(isVegan));
}

/** Says what the menu says, and not that the kitchen has nothing. */
const NO_VEGAN = "Ruokalistalla ei ole vegaanista pääruokaa";

/**
 * The caterer's name for a dish, down to the dish. It writes the plain name
 * and a fancy one round a dash, in either order: "Marry me - juustoista
 * broilerikastiketta", "Tulista jauhelihapataa - Chili con carnea". The one
 * that goes on in lower case is the plain one.
 */
export function shortDish(name: string): string {
  const [first, second] = name.split(/\s+[-–]\s+/);
  const plain = second && /^\p{Ll}/u.test(second) ? second : first;
  return plain.replace(/\s+ja kasviksia$/i, "").trim();
}

/** Dishes one after another, as a sentence has them. */
function listed(dishes: string[], separator: string): string {
  return dishes
    .map(shortDish)
    .map((dish, index) => {
      if (index === 0) return dish.charAt(0).toLocaleUpperCase("fi-FI") + dish.slice(1);
      // A name in capitals, such as Butter Chicken, keeps them.
      return /\p{Lu}/u.test(dish.slice(1)) ? dish : dish.charAt(0).toLocaleLowerCase("fi-FI") + dish.slice(1);
    })
    .join(separator);
}

function eveningBefore(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1, HOUR, MINUTE).getTime();
}

function weeklyNudges(days: CanteenDayMenu[], diet: LunchDiet): LunchNudge[] {
  const weeks = new Map<string, { monday: Date; days: CanteenDayMenu[] }>();
  for (const menu of days) {
    const date = parseLocalISO(menu.date);
    if (!date) continue;
    const monday = getMondayOfWeek(0, date);
    const key = formatLocalISO(monday);
    const week = weeks.get(key) ?? { monday, days: [] };
    week.days.push(menu);
    weeks.set(key, week);
  }
  return [...weeks].flatMap(([key, week]) => {
    const dishes = week.days.flatMap((menu) => dishesFor(menu, diet)[0] ?? []);
    if (!dishes.length && diet !== "vegan") return [];
    return [{
      id: `${LUNCH_NUDGE_PREFIX}week-${key}`,
      at: eveningBefore(week.monday),
      title: "Ensi viikon kouluruoat",
      body: dishes.length
        ? listed(dishes.slice(0, DISHES_SHOWN), ", ") + (dishes.length > DISHES_SHOWN ? "… Katso loput" : "")
        : NO_VEGAN,
      date: week.days[0].date,
    }];
  });
}

function dailyNudges(days: CanteenDayMenu[], diet: LunchDiet): LunchNudge[] {
  return days.flatMap((menu) => {
    const date = parseLocalISO(menu.date);
    const dishes = dishesFor(menu, diet);
    if (!date || (!dishes.length && diet !== "vegan")) return [];
    return [{
      id: `${LUNCH_NUDGE_PREFIX}day-${menu.date}`,
      at: eveningBefore(date),
      title: "Huomenna ruokana",
      body: dishes.length
        ? listed(dishes, " tai ") + (diet === "vegan" && hasOtherSides(menu) ? ". Kaikki lisukkeet eivät ole vegaanisia." : "")
        : NO_VEGAN,
      date: menu.date,
    }];
  });
}

/**
 * The notifications to have waiting on the phone. Holidays need no rule of
 * their own: the caterer has no menu for them. `choice` is null until the
 * student has been asked.
 */
export function planLunchNudges(
  days: CanteenDayMenu[],
  choice: LunchNudgeChoice | null,
  now: number,
  diet: LunchDiet = "all",
): LunchNudge[] {
  if (choice === "off") return [];
  const inOrder = days
    .filter(({ sections }) => sections.length)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (choice === null) {
    return weeklyNudges(inOrder, diet)
      .filter(({ at }) => at >= now + QUIET_MS)
      .slice(0, UNASKED_LIMIT);
  }
  return (choice === "daily" ? dailyNudges(inOrder, diet) : weeklyNudges(inOrder, diet)).filter(({ at }) => at > now);
}
