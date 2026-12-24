import { router } from "expo-router";
import { wilmaErrorText } from "./wilmaErrorText";

export { isWilmaSessionExpired, wilmaErrorText, wilmaSendFailure } from "./wilmaErrorText";

/**
 * Turns a failed Wilma request into the sentence a page shows, and sends the
 * student back to the Wilma tab when the session has expired.
 *
 * Not reported to Sentry here: `gqlFetch` already reports every transport,
 * HTTP and GraphQL failure it throws, and a second report from each page
 * would count one outage many times over.
 *
 * An expired session cannot be retried from the page — the client has
 * already tried to log in again and cleared the token — so a retry button
 * would only fail again. The Wilma tab notices the missing token when it is
 * shown and puts up the login form.
 */
export function wilmaPageErrorText(error: unknown, fallback: string): string {
  const text = wilmaErrorText(error, fallback);
  if (text !== null) return text;
  leaveExpiredWilmaSession();
  return "Wilma-istunto on vanhentunut. Kirjaudu uudelleen.";
}

function leaveExpiredWilmaSession() {
  // The pattern the end of onboarding uses: close whatever is stacked over
  // the tab (on iOS the Wilma pages sit in the tab's own stack, on Android
  // they are pushed over the tabs), then land on the Wilma tab.
  if (router.canDismiss()) router.dismissAll();
  router.replace("/home");
}
