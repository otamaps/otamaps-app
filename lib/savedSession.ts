import AsyncStorage from "@react-native-async-storage/async-storage";
import { isAuthRetryableFetchError, type Session } from "@supabase/supabase-js";
import {
  chooseSession,
  isSessionExpired,
  parseSavedSession,
  type SessionAnswer,
} from "./offlineCore";
import { AUTH_STORAGE_KEY, supabase } from "./supabase";

/**
 * How long to wait for Supabase before using the saved login. Left alone it
 * retries a failed refresh for up to 30 seconds, which is a launch spent
 * looking at a spinner.
 */
const SESSION_WAIT_MS = 5_000;
/** How long one failure is trusted, so each caller does not wait in turn. */
const UNREACHABLE_TRUST_MS = 30_000;

let unreachableAt = 0;

/** The login on this phone, whether or not its token is still valid. */
async function readSavedSession(): Promise<Session | null> {
  const raw = await AsyncStorage.getItem(AUTH_STORAGE_KEY).catch(() => null);
  return parseSavedSession(raw) as Session | null;
}

/**
 * The session, falling back to the saved login when the server cannot be
 * reached. `supabase.auth.getSession()` alone answers `null` both when nobody
 * is signed in and when an expired token could not be renewed, and taking the
 * second for the first sent signed-in students to the welcome screen for as
 * long as the server was down.
 *
 * For deciding what to show and which saved data to read. A session marked
 * `offline` has an expired token, so nothing may be written with it.
 */
export async function getSessionOrSaved(): Promise<{
  session: Session | null;
  offline: boolean;
}> {
  const saved = await readSavedSession();
  if (
    saved &&
    isSessionExpired(saved, Date.now()) &&
    Date.now() - unreachableAt < UNREACHABLE_TRUST_MS
  ) {
    return { session: saved, offline: true };
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const answer = await Promise.race<SessionAnswer<Session>>([
    supabase.auth
      .getSession()
      .then(({ data, error }): SessionAnswer<Session> => {
        if (data.session) return { kind: "session", session: data.session };
        return isAuthRetryableFetchError(error)
          ? { kind: "unreachable" }
          : { kind: "none" };
      }),
    new Promise<SessionAnswer<Session>>((resolve) => {
      timer = setTimeout(() => resolve({ kind: "unreachable" }), SESSION_WAIT_MS);
    }),
  ]).finally(() => clearTimeout(timer));

  unreachableAt = answer.kind === "unreachable" ? Date.now() : 0;
  return chooseSession(answer, saved);
}

/**
 * Signs out, on this phone at least. With an expired token and no server,
 * Supabase returns an error and keeps the login, and the next launch would
 * then open straight back into the account. Removing the login first leaves
 * Supabase nothing to renew, and it still announces the sign-out.
 */
export async function signOutOfSupabase(): Promise<{ error: Error | null }> {
  const saved = await readSavedSession();
  if (saved && isSessionExpired(saved, Date.now())) {
    await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
  }
  const { error } = await supabase.auth.signOut();
  // With a token still valid, Supabase forgets the login here and then
  // reports that it could not tell the server. This phone is signed out.
  return { error: error && (await readSavedSession()) ? error : null };
}
