import { supabase } from "./supabase";
import { postJson } from "./wilma/authBroker";

/** Counted by `get_admin_stats` in the database, which answers only admins. */
export type AdminStats = {
  /** The last 30 days, today last. `day` is a Finnish calendar day. */
  days: { day: string; users: number }[];
  activeWeek: number;
  activeMonth: number;
  accounts: number;
  newAccountsMonth: number;
  messageNotifications: number;
  pushPhones: number;
  locationSharing: number;
  backgroundLocation: number;
};

/** What the Wilma server holds in memory now. A restart of it starts from zero. */
export type LiveStats = {
  sessions: number;
  students: number;
  backgroundSessions: number;
  startedAt: string;
};

/** Null for anyone who is not an admin. */
export async function getAdminStats(): Promise<AdminStats | null> {
  const { data, error } = await supabase.rpc("get_admin_stats");
  if (error) throw error;
  return data as AdminStats | null;
}

/** Null when the server is down, or older than this feature. */
export async function getLiveStats(): Promise<LiveStats | null> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) return null;
  return postJson<LiveStats>("/v1/admin/live", {}, token).catch(() => null);
}
