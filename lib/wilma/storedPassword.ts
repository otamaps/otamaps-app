import { supabase } from "../supabase";
import { postJson } from "./authBroker";

/**
 * Some features work while the app is closed, and the student has let the
 * server keep their Wilma password for them. After a Wilma login the password
 * may be a new one, so the server gets it for all of those features at once. It
 * stores nothing for a student who has turned none of them on.
 */
export async function renewStoredWilmaPassword(username: string, password: string): Promise<void> {
  try {
    const token = (await supabase.auth.getSession()).data.session?.access_token;
    if (!token) return;
    await postJson("/v1/wilma-access/renew", { username: username.trim(), password }, token);
  } catch (error) {
    // Also when the server does not have this yet.
    console.warn("The server did not get the new Wilma password", error);
  }
}
