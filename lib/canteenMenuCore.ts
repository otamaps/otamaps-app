export type CanteenMenuMeal = {
  name: string;
  diets: string[];
};

export type CanteenMenuSection = {
  title: string;
  meals: CanteenMenuMeal[];
};

export type CanteenDayMenu = {
  date: string;
  sections: CanteenMenuSection[];
};

type CompassMeal = {
  name?: unknown;
  diets?: unknown;
};

type CompassPackage = {
  sortOrder?: unknown;
  name?: unknown;
  meals?: unknown;
};

type CompassMenu = {
  date?: unknown;
  menuPackages?: unknown;
};

type CompassInitialMenu = {
  weekMenu?: { menus?: unknown };
};

const INITIAL_MENU_MARKER = "window.__INITIAL_MENU__ = ";
const SCHOOL_PACKAGE_SORT_ORDERS = new Set([1, 72, 80]);

function clean(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

export function extractCompassInitialMenu(html: string): CompassInitialMenu {
  const markerIndex = html.indexOf(INITIAL_MENU_MARKER);
  if (markerIndex < 0) throw new Error("Ruokalistan dataa ei löytynyt.");
  const jsonStart = markerIndex + INITIAL_MENU_MARKER.length;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = jsonStart; index < html.length; index += 1) {
    const character = html[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) {
        return JSON.parse(html.slice(jsonStart, index + 1)) as CompassInitialMenu;
      }
    }
  }
  throw new Error("Ruokalistan data oli virheellinen.");
}

function normalizePackage(
  value: CompassPackage,
  index: number
): CanteenMenuSection | null {
  const meals = Array.isArray(value.meals)
    ? (value.meals as CompassMeal[]).flatMap((meal) => {
        const name = clean(meal.name);
        if (!name) return [];
        return [{
          name,
          diets: Array.isArray(meal.diets)
            ? meal.diets.map(clean).filter(Boolean)
            : [],
        }];
      })
    : [];
  if (!meals.length) return null;

  const sortOrder = Number(value.sortOrder);
  const suppliedTitle = clean(value.name);
  const title = suppliedTitle ||
    (sortOrder === 72
      ? "Kasvislounas"
      : sortOrder === 80
        ? "Lounas"
        : `Linjasto ${index + 1}`);
  return { title, meals };
}

export function selectOtaniemiSchoolMenu(
  initialMenu: CompassInitialMenu,
  date: string
): CanteenDayMenu | null {
  const menus = Array.isArray(initialMenu.weekMenu?.menus)
    ? (initialMenu.weekMenu?.menus as CompassMenu[])
    : [];
  const day = menus.find((menu) => clean(menu.date).slice(0, 10) === date);
  if (!day || !Array.isArray(day.menuPackages)) return null;

  const schoolPackages = (day.menuPackages as CompassPackage[]).filter((item) => {
    const title = clean(item.name).toLocaleLowerCase("fi-FI");
    return title.includes("otaniemen lukion") ||
      SCHOOL_PACKAGE_SORT_ORDERS.has(Number(item.sortOrder));
  });
  const sections = schoolPackages.flatMap((item, index) => {
    const section = normalizePackage(item, index);
    return section ? [section] : [];
  });
  return sections.length ? { date, sections } : null;
}

/** Lunch is over for everyone by this hour, and the next day's food is the news. */
const LUNCH_OVER_HOUR = 14;

/** The food to show now: today's until lunch is over, then the next school day's. */
export function menuToShow(days: CanteenDayMenu[], now: Date): CanteenDayMenu | null {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (now.getHours() >= LUNCH_OVER_HOUR ? 1 : 0));
  const pad = (value: number) => String(value).padStart(2, "0");
  const first = `${from.getFullYear()}-${pad(from.getMonth() + 1)}-${pad(from.getDate())}`;
  return (
    days
      .filter((day) => day.date >= first)
      .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
  );
}

/** Whether food that was still to come is gone altogether from what was fetched. */
export function lostMenus(saved: CanteenDayMenu[], fetched: CanteenDayMenu[], today: string): boolean {
  const ahead = (days: CanteenDayMenu[]) => days.some((day) => day.date > today);
  return ahead(saved) && !ahead(fetched);
}

/**
 * The caterer's mark for vegan: its own page filters by it. It is on each food
 * and not on the meal, so a vegan main dish can come with a side that is not.
 * A name such as "kasvis" says nothing of milk or egg.
 */
export const isVegan = (meal: CanteenMenuMeal) => meal.diets.includes("Veg");

/** Its marks for a heart symbol, a small climate footprint and Kela's support. */
const NOT_DIETS = new Set(["*", "ILM", "KELA"]);

/** The marks that say who can eat it, which its own page shows in the same way. */
export const dietMarks = (meal: CanteenMenuMeal) => meal.diets.filter((mark) => !NOT_DIETS.has(mark)).join(", ");
