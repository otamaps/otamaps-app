/**
 * What a message's sign-up status says in the message list. Pure — no React
 * Native, no `@/` imports — as its test build compiles this file on its own.
 */

export type MessageStatus = {
  /** Short Finnish text for the row. */
  label: string;
  /** "action" when the student still has something to do, "done" otherwise. */
  tone: "action" | "done";
};

/** "22.05.2026 09:00" → "22.5. klo 9.00", as Finnish writes a deadline. */
function finnishDeadline(value: string): string | null {
  const match = /(\d{1,2})\.(\d{1,2})\.\d{4}\s+(\d{1,2})[:.](\d{2})/.exec(value);
  if (!match) return null;
  const [, day, month, hours, minutes] = match;
  return `${Number(day)}.${Number(month)}. klo ${Number(hours)}.${minutes}`;
}

/**
 * Wilma's status for an invitation or sign-up (`applying.status`) in Finnish.
 *
 * Wilma sends two vocabularies: `present`, `absent` and `unknown` for an
 * invitation answered with attendance, and `PendingReg`, `Applied` and
 * `Dismissed` for a sign-up such as booking a guidance counsellor's slot,
 * where `extraInfo` holds the sign-up's deadline. Matched without regard to
 * case. `null` for a status not listed here, so Wilma's English never
 * reaches the screen.
 */
export function messageStatus(
  applying: { status: string; extraInfo?: string } | null | undefined
): MessageStatus | null {
  if (!applying) return null;
  switch (applying.status.trim().toLowerCase()) {
    case "pendingreg": {
      const deadline = finnishDeadline(applying.extraInfo ?? "");
      return {
        label: deadline ? `Ilmoittaudu viim. ${deadline}` : "Ilmoittautuminen auki",
        tone: "action",
      };
    }
    case "applied":
      return { label: "Ilmoittauduttu", tone: "done" };
    case "dismissed":
      return { label: "Ohitettu", tone: "done" };
    case "unknown":
      return { label: "Ei vastattu", tone: "action" };
    case "present":
      return { label: "Osallistuu", tone: "done" };
    case "absent":
      return { label: "Ei osallistu", tone: "done" };
    default:
      return null;
  }
}
