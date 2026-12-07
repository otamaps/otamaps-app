import { supabase } from "@/lib/supabase";

/** The columns of the signed-in user's own `users` row that screens show. */
export type OwnProfileRow = {
  id: string;
  name: string | null;
  class: string | null;
  color: string | null;
  code: string | null;
  role: "user" | "admin" | null;
};

/** Reads the signed-in user's own row. `null` when the row does not exist yet. */
export async function fetchOwnProfile(userId: string): Promise<OwnProfileRow | null> {
  const { data, error } = await supabase
    .from("users")
    .select("id, name, class, color, code, role")
    .eq("id", userId)
    .maybeSingle<OwnProfileRow>();
  if (error) throw error;
  return data;
}

/**
 * Calls `onChange` when the signed-in user's own row changes.
 *
 * The id check in the handler is not redundant with the filter. The users
 * SELECT policy also lets a user read their accepted friends' rows, and
 * Realtime delivers every row that passes RLS, so an unfiltered or
 * mis-filtered subscription would hand a friend's name, colour, code and
 * role to the Me tab as if they were this user's.
 *
 * Returns the unsubscribe function.
 */
export function subscribeToOwnProfile(
  userId: string,
  onChange: (row: Partial<OwnProfileRow>) => void,
): () => void {
  const channel = supabase
    .channel(`profile_changes_${userId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "users",
        filter: `id=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new as Partial<OwnProfileRow> | undefined;
        if (!row || row.id !== userId) return;
        onChange(row);
      },
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

/**
 * Saves the edit-profile form to both the auth metadata and the `users` row.
 *
 * `details` is left out for a Wilma-verified profile: its name and class come
 * from Wilma, and the database rejects an update that changes them at all.
 */
export async function saveOwnProfile(
  userId: string,
  changes: {
    color: string;
    details?: { name: string; class: string; code: string };
  },
): Promise<void> {
  const { color, details } = changes;

  const { error: authError } = await supabase.auth.updateUser({
    data: details
      ? {
          full_name: details.name,
          class: details.class,
          color,
          code: details.code,
        }
      : { color },
  });
  if (authError) throw authError;

  const updatedAt = new Date().toISOString();
  const { error: rowError } = await supabase
    .from("users")
    .update(
      details
        ? {
            name: details.name,
            class: details.class,
            color,
            updated_at: updatedAt,
          }
        : { color, updated_at: updatedAt },
    )
    .eq("id", userId);
  if (rowError) throw rowError;
}
