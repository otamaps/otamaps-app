import { isTransientNetworkError } from "./networkErrors";
import { reportHandledError } from "./sentry";
import { supabase } from "./supabase";

/**
 * Asks for the signed-in student's account to be deleted. Nothing is deleted
 * here: an admin sees the request on the admin page and handles it. Throws an
 * error whose message can be shown.
 */
export async function requestAccountDeletion(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error("Kirjaudu ensin sisään.");

  const { error } = await supabase.from("to_be_deleted").insert({ id: userId });
  // 23505: the row is already there, so the request has been made before.
  if (!error || error.code === "23505") return;

  if (isTransientNetworkError(error)) {
    throw new Error("Palvelimeen ei saada yhteyttä. Yritä myöhemmin uudelleen.");
  }
  reportHandledError(error, { area: "account", operation: "request_deletion" });
  throw new Error("Pyyntöä ei voitu lähettää. Yritä myöhemmin uudelleen.");
}
