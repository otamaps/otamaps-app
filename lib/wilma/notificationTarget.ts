export type NotificationTarget =
  | { pathname: "/wilma/message"; params: { id: string } }
  | { pathname: "/wilma/messages" }
  | { pathname: "/me/lunch"; params: { date?: string } }
  | { pathname: "/home" };

/**
 * Where a tap on a notification leads, from the data that came with it.
 * Null for one this version does not know: the app then just opens.
 */
export function notificationTarget(data: unknown): NotificationTarget | null {
  if (typeof data !== "object" || data === null) return null;
  const { kind, messageId, date } = data as { kind?: unknown; messageId?: unknown; date?: unknown };
  if (kind === "wilma-message") {
    const id = Number(messageId);
    return Number.isInteger(id) && id > 0
      ? { pathname: "/wilma/message", params: { id: String(id) } }
      : { pathname: "/wilma/messages" };
  }
  if (kind === "wilma-messages") return { pathname: "/wilma/messages" };
  if (kind === "lunch-menu") {
    return { pathname: "/me/lunch", params: typeof date === "string" ? { date } : {} };
  }
  // The login form is on Tänään.
  if (kind === "wilma-password") return { pathname: "/home" };
  return null;
}
