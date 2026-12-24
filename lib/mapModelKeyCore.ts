/**
 * Pure: compiled alone for `yarn test:map-model-key`, so it imports nothing.
 *
 * What a saved model of the map is known by. Drawing them all is the heaviest
 * work the app does, several seconds on a slow phone, and it gives the same
 * files at nearly every launch.
 */

/**
 * 64 bits of a value of plain data, as text. Two hashes side by side, as one of
 * 32 bits could let a changed map pass for the old one.
 *
 * It goes through the data itself: the map is 40,000 numbers, but over half a
 * million characters as JSON, and reading those one by one took a slow phone
 * as long as drawing a floor.
 */
export function dataHash(value: unknown): string {
  let a = 0x811c9dc5;
  let b = 0x9747b28c;
  const mix = (word: number) => {
    a = Math.imul(a ^ word, 0x01000193);
    a ^= a >>> 15;
    b = Math.imul(b ^ word, 0x5bd1e995);
    b ^= b >>> 13;
  };
  const number = new Float64Array(1);
  const words = new Uint32Array(number.buffer);
  // Names of properties and types come back hundreds of times.
  const texts = new Map<string, number>();
  const mixText = (text: string) => {
    let hash = texts.get(text);
    if (hash === undefined) {
      hash = 0x811c9dc5;
      for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
      texts.set(text, hash);
    }
    mix(text.length);
    mix(hash);
  };
  // Each kind starts with a number of its own, so that "1", 1 and [1] differ.
  const visit = (item: unknown) => {
    if (typeof item === "number") {
      number[0] = item;
      mix(1);
      mix(words[0]);
      mix(words[1]);
    } else if (typeof item === "string") {
      mix(2);
      mixText(item);
    } else if (Array.isArray(item)) {
      mix(3);
      mix(item.length);
      for (let i = 0; i < item.length; i++) visit(item[i]);
    } else if (item && typeof item === "object") {
      const names = Object.keys(item);
      mix(4);
      mix(names.length);
      for (const name of names) {
        mixText(name);
        visit((item as Record<string, unknown>)[name]);
      }
    } else {
      mix(item === true ? 5 : item === false ? 6 : 7);
    }
  };
  visit(value);
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

/** A model on the disk: what it was drawn from, its file and where it stands. */
export type SavedModel = { from: string; id: string; anchor: [number, number] };

/** One for light and one for dark mode. */
const MOST_SAVED = 2;

/** The list in the file, or an empty one when it is absent or damaged. */
export function parseSavedModels(raw: string | null): SavedModel[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter(
      (entry): entry is SavedModel =>
        typeof entry?.from === "string" &&
        typeof entry.id === "string" &&
        Array.isArray(entry.anchor) &&
        entry.anchor.length === 2 &&
        entry.anchor.every(Number.isFinite),
    );
  } catch {
    return [];
  }
}

/** The list with a new model first, and without those that are too old to be of use. */
export function withSavedModel(saved: SavedModel[], added: SavedModel): SavedModel[] {
  return [added, ...saved.filter(({ from }) => from !== added.from)].slice(0, MOST_SAVED);
}
