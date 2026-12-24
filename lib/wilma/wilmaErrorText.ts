import { isNetworkError, isTransientNetworkError } from "../networkErrors";

/**
 * Pure: compiled alone for `yarn test:wilma-errors`, so it imports only
 * relative, dependency-free files.
 *
 * The Wilma pages used to show `error.message` as it came. `gqlFetch` passes
 * the fetch error and the server's own GraphQL message through unchanged, so
 * an offline student read React Native's "Network request failed" and a
 * server fault showed the server's English text.
 */

/** Shown under a "Yritä uudelleen" button, so it does not say it again. */
export const WILMA_NETWORK_ERROR_TEXT = "Yhteys Wilmaan ei toimi.";

/**
 * The client names the error it throws once its own re-login has failed and
 * it has cleared the session. Matched by name rather than `instanceof`: it is
 * a plain `Error` with the name set, and the name is what survives the
 * client's cache and promise chains. The message is the server's, so it says
 * nothing reliable.
 */
export function isWilmaSessionExpired(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    (error as { name?: unknown }).name === "WilmaAuthenticationError"
  );
}

/**
 * Short Finnish copy for a failed Wilma request: the network sentence for a
 * connection failure, and otherwise the page's own `fallback`. Returns `null`
 * when the session has expired, because no message on the page can fix that
 * and the caller has to send the student back to log in.
 */
export function wilmaErrorText(error: unknown, fallback: string): string | null {
  if (isWilmaSessionExpired(error)) return null;
  return isConnectionFailure(error) ? WILMA_NETWORK_ERROR_TEXT : fallback;
}

function isConnectionFailure(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return isTransientNetworkError(error) || (message !== "" && isNetworkError(message));
}

/**
 * What to say when a message could not be sent. Without an answer nobody
 * knows whether it went — Wilma may only have been slow — and "failed, try
 * again" would have the student send the teacher a second copy. So that case
 * says so, and every case says where to look first: not every lost connection
 * is recognised as one, and the server can lose Wilma's answer as well.
 */
export function wilmaSendFailure(error: unknown): { title: string; message: string } {
  if (isWilmaSessionExpired(error)) {
    // Said on the page the student is on, so the text typed so far is not
    // lost on the way to the login form.
    return {
      title: "Lähetys epäonnistui",
      message: "Wilma-istunto on vanhentunut. Kirjaudu uudelleen Tänään-välilehdellä.",
    };
  }
  if (isConnectionFailure(error)) {
    return {
      title: "Lähetystä ei voitu vahvistaa",
      message:
        "Yhteys Wilmaan ei toiminut. Viesti on silti voinut lähteä, joten katso Wilman Lähetetyt-kansiosta ennen kuin lähetät sen uudelleen.",
    };
  }
  return {
    title: "Lähetys epäonnistui",
    message:
      "Tarkista Wilman Lähetetyt-kansiosta, ettei viesti lähtenyt, ja yritä sitten uudelleen.",
  };
}
