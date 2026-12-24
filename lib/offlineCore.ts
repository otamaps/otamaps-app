/**
 * Pure: compiled alone for `yarn test:offline`, so it imports nothing.
 *
 * The rules for running on saved data while the server cannot be reached.
 */

/**
 * Whether a response came from in front of the server rather than from it:
 * the proxy could not reach it. 520–530 are Cloudflare's own codes; 530 is
 * what every request gets while the tunnel to the server is down.
 */
export function isGatewayFailure(status: number): boolean {
  return (status >= 502 && status <= 504) || (status >= 520 && status <= 530);
}

/**
 * Whether a refused login renewal leaves it open if the login is still good.
 *
 * Supabase deletes the saved login on nearly every refusal: a 404 from a
 * server that is only half started, a 401 for a wrong public key, a 429 when
 * the whole school renews at once. The student then had to sign in again when
 * the server was well. A login that really is gone gets a 400 with JSON from
 * the login service itself, and nothing else does.
 */
export function isLoginUndecided(
  url: string,
  status: number,
  contentType: string | null,
): boolean {
  if (!url.includes("/auth/v1/token?grant_type=refresh_token")) return false;
  return status >= 400 && !(status === 400 && !!contentType?.includes("json"));
}

/** The parts of a stored Supabase session that running offline depends on. */
export type SavedSession = {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  user: { id: string };
};

/** The session as Supabase stored it, or `null` when it is absent or damaged. */
export function parseSavedSession(raw: string | null): SavedSession | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<SavedSession> | null;
    return value &&
      typeof value.access_token === "string" &&
      typeof value.refresh_token === "string" &&
      typeof value.user?.id === "string"
      ? (value as SavedSession)
      : null;
  } catch {
    return null;
  }
}

export function isSessionExpired(session: SavedSession, nowMs: number): boolean {
  return (session.expires_at ?? 0) * 1000 <= nowMs;
}

/**
 * How asking for the session ended. `unreachable` covers both a failed
 * connection and no answer in time: neither says anything about whether the
 * login is still good, so neither may sign the user out.
 */
export type SessionAnswer<S> =
  | { kind: "session"; session: S }
  | { kind: "unreachable" }
  | { kind: "none" };

export function chooseSession<S>(
  answer: SessionAnswer<S>,
  saved: S | null,
): { session: S | null; offline: boolean } {
  if (answer.kind === "session") return { session: answer.session, offline: false };
  if (answer.kind === "unreachable" && saved) return { session: saved, offline: true };
  return { session: null, offline: false };
}

export type SavedRows<T> = { data: T[]; timestamp: number };

/** Saved rows, or `null` when there is nothing usable to show. */
export function parseSavedRows<T>(raw: string | null): SavedRows<T> | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<SavedRows<T>> | null;
    return value &&
      Array.isArray(value.data) &&
      value.data.length > 0 &&
      typeof value.timestamp === "number"
      ? (value as SavedRows<T>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Whether a download may replace the rows on screen. The school never has no
 * rooms: an empty answer means the request went out without a valid login and
 * the database hid the rows, so it must not wipe a map that works.
 */
export function mayReplaceRows(current: unknown[], fetched: unknown[]): boolean {
  return fetched.length > 0 || current.length === 0;
}

/**
 * Whether a download is what the phone had saved already. The map is worked
 * out afresh from rows that are new objects, whatever is in them, and the
 * school seldom changes.
 */
export function isSameRows(saved: unknown[], fetched: unknown[]): boolean {
  return saved.length === fetched.length && JSON.stringify(saved) === JSON.stringify(fetched);
}
