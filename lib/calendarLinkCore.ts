/**
 * Where a link in a Google Calendar event leads in the app. The events link to
 * `https://otamaps.fi/avaa/...`, as Google takes no other scheme, and the same
 * address is a web page for a phone without the app. The button on that page
 * comes here with the app's own scheme.
 *
 * Null for every other link, which is left as it is.
 */
export function calendarLinkTarget(link: string): string | null {
  const match = /^(?:https?:\/\/(?:www\.)?otamaps\.fi\/|otamaps[a-z]+:\/\/\/?|\/)avaa\/(tunti|huone)\/?(?:\?([^#]*))?(?:#.*)?$/i.exec(link);
  if (!match) return null;
  const params = readParams(match[2] ?? "");

  if (match[1].toLowerCase() === "huone") {
    const room = params.nimi?.trim();
    return room ? `/map?roomQuery=${encodeURIComponent(room)}` : "/map";
  }
  const day = params.paiva ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? `/home?paiva=${day}` : "/home";
}

function readParams(query: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const pair of query.split("&")) {
    const [key, value = ""] = pair.split("=");
    if (!key) continue;
    try {
      // The server writes a space as "+", which decodeURIComponent leaves in.
      params[key] = decodeURIComponent(value.replace(/\+/g, " "));
    } catch {
      // A broken escape is as good as a missing value.
    }
  }
  return params;
}
