export type NotificationTarget =
  | { pathname: "/wilma/message"; params: { id: string } }
  | { pathname: "/wilma/messages" }
  | { pathname: "/home" };

/**
 * Where a tap on a notification leads, from the data the server sent with it.
 * Null for one this version does not know: the app then just opens.
 */
export function notificationTarget(data: unknown): NotificationTarget | null {
  if (typeof data !== "object" || data === null) return null;
  const { kind, messageId } = data as { kind?: unknown; messageId?: unknown };
  if (kind === "wilma-message") {
    const id = Number(messageId);
    return Number.isInteger(id) && id > 0
      ? { pathname: "/wilma/message", params: { id: String(id) } }
      : { pathname: "/wilma/messages" };
  }
  if (kind === "wilma-messages") return { pathname: "/wilma/messages" };
  // The login form is on Tänään.
  if (kind === "wilma-password") return { pathname: "/home" };
  return null;
}
