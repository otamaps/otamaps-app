import { isTransientNetworkError } from "@/lib/networkErrors";
import { reportHandledError } from "@/lib/sentry";
import { Alert } from "react-native";

/**
 * The server keeps the password for a calendar, so it is said and agreed to
 * first. Unlike with the message notifications, signing out does not end it.
 */
export function agreeToStorePassword(onAgree: () => void) {
  Alert.alert(
    "Tallennetaanko Wilma-salasanasi?",
    "OtaMapsin palvelin hakee lukujärjestyksesi noin puolen tunnin välein, myös kun olet kirjautunut ulos sovelluksesta. Sitä varten se tallentaa Wilma-tunnuksesi ja salasanasi salattuina. Kalenterin osalta tallennus päättyy, kun poistat yhteyden asetuksista.",
    [
      { text: "Peruuta", style: "cancel" },
      { text: "Tallenna ja jatka", onPress: onAgree },
    ],
  );
}

export function calendarProblem(failure: unknown, operation: string): string {
  if (isTransientNetworkError(failure)) return "Yhteys ei toimi. Yritä uudelleen.";
  const code = (failure as { code?: string }).code;
  // The server says the rest of these in Finnish, for the student to read.
  if (code && !["AUTH_SERVICE_UNAVAILABLE", "INVALID_REQUEST"].includes(code)) {
    return (failure as Error).message;
  }
  reportHandledError(failure, { area: "calendar", operation });
  return !code && failure instanceof Error && failure.name === "Error"
    ? failure.message
    : "Jokin meni vikaan. Yritä uudelleen.";
}
