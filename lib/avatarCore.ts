/**
 * What people are drawn as: a shape over a pair of shoulders, in shades of
 * their own colour. The shape is picked from the account id, so that a person
 * has the same one on every phone with nothing of it saved.
 */

/** Below this many points the shape is a speck, and a letter is drawn instead. */
export const SMALLEST_FIGURE = 32;

/** FNV-1a, whose last bits differ even between ids that are nearly the same. */
function hashOf(id: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * In a box of about 24 by 24. None of them is a letter, which would be the
 * wrong initial for nearly everyone.
 *
 * They are filled outlines, not strokes: only the corners are rounded, and a
 * stroke's end is either square or a whole half circle. Inside corners are
 * nearly sharp, as a curve that runs alongside the outer one has to be
 * tighter by the width of the line. Fill with "evenodd", as the closed ones
 * have a hole.
 */
export const GLYPHS = [
  "M-5 6A2.7 2.7 0 0 0 -2.3 8.7L1.37 8.7A1 1 0 0 1 2.23 9.18L7.32 17.45A5.5 5.5 0 0 0 16.68 17.45L21.77 9.18A1 1 0 0 1 22.63 8.7L26.3 8.7A2.7 2.7 0 0 0 29 6L29 4A2.7 2.7 0 0 0 26.3 1.3L21.01 1.3A5.5 5.5 0 0 0 16.32 3.92L12.85 9.56A1 1 0 0 1 11.15 9.56L7.68 3.92A5.5 5.5 0 0 0 2.99 1.3L-2.3 1.3A2.7 2.7 0 0 0 -5 4Z",
  "M-5 19A2.7 2.7 0 0 0 -2.3 21.7L2.99 21.7A5.5 5.5 0 0 0 7.68 19.08L11.15 13.44A1 1 0 0 1 12.85 13.44L16.32 19.08A5.5 5.5 0 0 0 21.01 21.7L26.3 21.7A2.7 2.7 0 0 0 29 19L29 17A2.7 2.7 0 0 0 26.3 14.3L22.63 14.3A1 1 0 0 1 21.77 13.82L16.68 5.55A5.5 5.5 0 0 0 7.32 5.55L2.23 13.82A1 1 0 0 1 1.37 14.3L-2.3 14.3A2.7 2.7 0 0 0 -5 17Z",
  "M-3.23 17.64A2.7 2.7 0 0 0 0.57 17.29L5.26 11.67A1 1 0 0 1 6.79 11.66L12.86 18.83A5.5 5.5 0 0 0 21.11 18.99L28.9 10.49A2.7 2.7 0 0 0 28.74 6.68L27.26 5.32A2.7 2.7 0 0 0 23.45 5.49L17.88 11.57A1 1 0 0 1 16.38 11.54L10.21 4.25A5.5 5.5 0 0 0 1.79 4.28L-5.11 12.56A2.7 2.7 0 0 0 -4.77 16.36Z",
  "M7.76 -1.99A6 6 0 0 1 16.24 -1.99L25.99 7.76A6 6 0 0 1 25.99 16.24L16.24 25.99A6 6 0 0 1 7.76 25.99L-1.99 16.24A6 6 0 0 1 -1.99 7.76ZM11.29 4.94A1 1 0 0 1 12.71 4.94L19.06 11.29A1 1 0 0 1 19.06 12.71L12.71 19.06A1 1 0 0 1 11.29 19.06L4.94 12.71A1 1 0 0 1 4.94 11.29Z",
  "M-2.2 3.8A6 6 0 0 1 3.8 -2.2L20.2 -2.2A6 6 0 0 1 26.2 3.8L26.2 20.2A6 6 0 0 1 20.2 26.2L3.8 26.2A6 6 0 0 1 -2.2 20.2ZM5.2 6.2A1 1 0 0 1 6.2 5.2L17.8 5.2A1 1 0 0 1 18.8 6.2L18.8 17.8A1 1 0 0 1 17.8 18.8L6.2 18.8A1 1 0 0 1 5.2 17.8Z",
  "M-1.29 20.71A2.7 2.7 0 0 0 2.53 20.71L11.29 11.94A1 1 0 0 1 12.71 11.94L21.47 20.71A2.7 2.7 0 0 0 25.29 20.71L26.71 19.29A2.7 2.7 0 0 0 26.71 15.47L15.89 4.66A5.5 5.5 0 0 0 8.11 4.66L-2.71 15.47A2.7 2.7 0 0 0 -2.71 19.29Z",
  "M27.53 13.55A22.7 22.7 0 0 1 -3.53 13.55Q-5.39 11.59 -3.32 9.86L-1.79 8.57Q0.28 6.83 2.19 8.74A15.3 15.3 0 0 0 21.81 8.74Q23.72 6.83 25.79 8.57L27.32 9.86Q29.39 11.59 27.53 13.55Z",
  "M25.55 3.69A24.7 24.7 0 0 1 3.69 25.55Q1 25.7 1 23L1 21Q1 18.3 3.69 18.09A17.3 17.3 0 0 0 18.09 3.69Q18.3 1 21 1L23 1Q25.7 1 25.55 3.69Z",
  "M20.31 25.55A24.7 24.7 0 0 1 -1.55 3.69Q-1.7 1 1 1L3 1Q5.7 1 5.91 3.69A17.3 17.3 0 0 0 20.31 18.09Q23 18.3 23 21L23 23Q23 25.7 20.31 25.55Z",
  "M-1.55 20.31A24.7 24.7 0 0 1 20.31 -1.55Q23 -1.7 23 1L23 3Q23 5.7 20.31 5.91A17.3 17.3 0 0 0 5.91 20.31Q5.7 23 3 23L1 23Q-1.7 23 -1.55 20.31Z",
  "M3.69 -1.55A24.7 24.7 0 0 1 25.55 20.31Q25.7 23 23 23L21 23Q18.3 23 18.09 20.31A17.3 17.3 0 0 0 3.69 5.91Q1 5.7 1 3L1 1Q1 -1.7 3.69 -1.55Z",
  "M6.8 1.6A6 6 0 0 1 17.2 1.6L26.21 17.2A6 6 0 0 1 21.01 26.2L2.99 26.2A6 6 0 0 1 -2.21 17.2ZM11.13 8.89A1 1 0 0 1 12.87 8.89L17.72 17.3A1 1 0 0 1 16.86 18.8L7.14 18.8A1 1 0 0 1 6.28 17.3Z",
  "M-4.7 6.8A6 6 0 0 1 1.3 0.8L22.7 0.8A6 6 0 0 1 28.7 6.8L28.7 17.2A6 6 0 0 1 22.7 23.2L1.3 23.2A6 6 0 0 1 -4.7 17.2ZM2.7 9.2A1 1 0 0 1 3.7 8.2L20.3 8.2A1 1 0 0 1 21.3 9.2L21.3 14.8A1 1 0 0 1 20.3 15.8L3.7 15.8A1 1 0 0 1 2.7 14.8Z",
  "M0.97 3.4A6 6 0 0 1 6.66 -.7L17.34 -.7A6 6 0 0 1 23.03 3.4L27.5 16.8A6 6 0 0 1 21.81 24.7L2.19 24.7A6 6 0 0 1 -3.5 16.8ZM7.44 7.38A1 1 0 0 1 8.39 6.7L15.61 6.7A1 1 0 0 1 16.56 7.38L19.43 15.98A1 1 0 0 1 18.48 17.3L5.52 17.3A1 1 0 0 1 4.57 15.98Z",
] as const;

/**
 * A smiling face, turned a little towards the name beside it. Placed as if on
 * a ball the size of the circle, so the far eye is narrower.
 */
const SMILE = "M6.84 3.59H8.44A2.1 2.1 0 0 1 10.54 5.69V15.49A2.1 2.1 0 0 1 8.44 17.59H6.84A2.1 2.1 0 0 1 4.74 15.49V5.69A2.1 2.1 0 0 1 6.84 3.59ZM28.44 3.59H29.89A1.9 1.9 0 0 1 31.78 5.49V15.69A1.9 1.9 0 0 1 29.89 17.59H28.44A1.9 1.9 0 0 1 26.54 15.69V5.49A1.9 1.9 0 0 1 28.44 3.59ZM31.93 27.99A17.66 17.66 0 0 1 4.54 27.99Q3.43 26.45 5.02 25.42L6.03 24.76Q7.62 23.73 8.77 25.24A12.66 12.66 0 0 0 27.71 25.24Q28.86 23.73 30.45 24.76L31.46 25.42Q33.05 26.45 31.93 27.99Z";

/**
 * Shapes that belong to one person, which fill the circle without shoulders.
 * By the hash of the account id and not the id, as this code is public.
 */
const OWN_FACES: Record<number, string> = {
  // The one who made the app.
  0xa5190357: SMILE,
};

export const ownFaceFor = (id: string): string | null => OWN_FACES[hashOf(id)] ?? null;

export const glyphFor = (id: string): string => GLYPHS[hashOf(id) % GLYPHS.length];

export const initialOf = (name: string | null | undefined): string =>
  ([...(name ?? "").trim()][0] ?? "?").toLocaleUpperCase("fi-FI");
