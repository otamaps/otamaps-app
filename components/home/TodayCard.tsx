import { PlatformSymbol } from "@/components/PlatformSymbol";
import { FriendFaces } from "@/components/friends/FriendFaces";
import { AppText, Pressable, useTheme } from "@/components/ui";
import { colors, radii } from "@/constants/theme";
import { fonts } from "@/constants/typography";
import { declineInvite, inviteFriend, mayOfferInvite } from "@/lib/friendSharing";
import { useLunchNow } from "@/lib/lunchNow";
import { reportHandledError } from "@/lib/sentry";
import { durationText, firstNames, type TodayCard as Card, untilText } from "@/lib/todayCardCore";
import { type AgendaLesson, finnishClock, roomBadge } from "@/lib/wilma/dayAgendaCore";
import { parseLocalISO, shortDateLabel, weekdayLabel } from "@/lib/wilma/scheduleDates";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Platform, StyleSheet, View } from "react-native";

/** The canteen queue's name on the map, whose card has the menu and the queue. */
const CANTEEN_ROOM = "Ruokalinjasto";

function lessonName(lesson: AgendaLesson): string {
  return [lesson.code || lesson.title, roomBadge(lesson.room)].filter(Boolean).join(" · ");
}

type BreakCard = Extract<Card, { kind: "break" }>;
/** All but a break, which is a note beside the title: see `BreakNote`. */
type ShownCard = Exclude<Card, BreakCard>;

/** What the friends on the card are there for: "Aino ja Eino samalla tunnilla". */
function togetherText(card: Card): string {
  const names = firstNames(card.friends);
  if (card.kind === "free") return `${names} ${card.friends.length > 1 ? "vapaina" : "vapaana"}`;
  return `${names} ${card.kind === "lunch" ? "samassa vuorossa" : "samalla tunnilla"}`;
}

function heading(card: ShownCard, queue: string | null): { title: string; trailing: string } {
  switch (card.kind) {
    case "lunch":
      return { title: `Ruoka ${finnishClock(card.start)}–${finnishClock(card.end)}`, trailing: queue ?? "" };
    case "now":
      return { title: lessonName(card.lesson), trailing: `${durationText(card.minutes)} jäljellä` };
    case "free":
      return { title: `Vapaata ${finnishClock(card.until)} asti`, trailing: durationText(card.minutes) };
    case "next":
      return { title: lessonName(card.lesson), trailing: untilText(card.minutes, card.lesson.start) };
    case "later": {
      const date = parseLocalISO(card.iso);
      return {
        title: [`Alkaa ${finnishClock(card.lesson.start)}`, roomBadge(card.lesson.room)].filter(Boolean).join(" · "),
        trailing: date ? `${weekdayLabel(date).slice(0, 2)} ${shortDateLabel(date)}` : "",
      };
    }
  }
}

/** The line under the heading, where there is something more to say than who. */
function detail(card: Card, menu: string | null): string | null {
  if (card.kind === "lunch") return menu;
  if (card.kind === "now" && card.next) {
    return `Seuraavaksi ${lessonName(card.next)} klo ${finnishClock(card.next.start)}`;
  }
  if (card.kind === "free") return `Sitten ${lessonName(card.next)}`;
  return null;
}

/**
 * The one card at the top of the Tänään tab: what matters now, and who you
 * are in it with. It changes through the day (`todayCard` decides to what)
 * rather than growing into a row of cards, so there is a single place to
 * look. A tap goes to the room it names on the map.
 *
 * With no friends yet, the friends' line says what would be there instead,
 * where someone is wondering exactly that — until they say "Ei kiitos".
 */
export function TodayCard({
  card,
  hasFriends,
  lockScreen,
}: {
  card: ShownCard;
  hasFriends: boolean | null;
  /** Puts today on the Lock Screen; `null` when it is there already or cannot be. */
  lockScreen: { start: () => void; busy: boolean } | null;
}) {
  const theme = useTheme();
  const { menu, queue } = useLunchNow(card.kind === "lunch");
  const [inviting, setInviting] = useState(false);
  // Off until the saved answer is read, so a declined offer never flashes up.
  const [offering, setOffering] = useState(false);
  useEffect(() => {
    let gone = false;
    mayOfferInvite()
      .then((may) => {
        if (!gone) setOffering(may);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);
  const decline = () => {
    setOffering(false);
    // Not saved, it is only asked once more.
    void declineInvite().catch(() => undefined);
  };

  const { title, trailing } = heading(card, queue);
  const more = detail(card, menu);
  const together = card.friends.length ? togetherText(card) : null;
  const room =
    card.kind === "lunch" ? CANTEEN_ROOM : card.kind === "free" ? "" : card.lesson.room;
  const showMap = () => router.navigate({ pathname: "/map", params: { roomQuery: room } });

  const invite = async () => {
    if (inviting) return;
    setInviting(true);
    try {
      await inviteFriend();
    } catch (error) {
      reportHandledError(error, { area: "friends", operation: "invite_from_today", level: "warning" });
      Alert.alert("Kutsu ei onnistunut", "Tarkista yhteys ja yritä uudelleen.");
    } finally {
      setInviting(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.card }]}>
      <Pressable
        onPress={showMap}
        rippleRadius={radii.sm}
        disabled={!room}
        accessibilityRole={room ? "button" : "text"}
        accessibilityLabel={[title, trailing, more, together].filter(Boolean).join(", ")}
        accessibilityHint={room ? "Näyttää paikan kartalla" : undefined}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <View style={styles.headingRow}>
          <AppText variant="title" numberOfLines={1} style={styles.title}>
            {title}
          </AppText>
          {trailing ? (
            <AppText variant="body" color="textMuted" numberOfLines={1} style={styles.trailing}>
              {trailing}
            </AppText>
          ) : null}
        </View>
        {more ? (
          <AppText variant="bodySmall" color="textMuted" numberOfLines={2} style={styles.detail}>
            {more}
          </AppText>
        ) : null}
        {together ? (
          <View style={styles.together}>
            <FriendFaces friends={card.friends} size={26} ring={theme.card} />
            <AppText variant="bodySmall" color="textSecondary" numberOfLines={2} style={styles.togetherText}>
              {together}
            </AppText>
          </View>
        ) : null}
      </Pressable>

      {hasFriends === false && offering ? (
        <>
          <AppText variant="bodySmall" color="textMuted" style={styles.detail}>
            {card.kind === "free"
              ? "Kuka muu on vapaana? Kun kaverisi ovat mukana, näet heidät tässä."
              : "Kun kaverisi ovat mukana, näet tässä, ketkä ovat samalla tunnilla."}
          </AppText>
          <View style={styles.buttons}>
            <View style={styles.third}>
              <CardButton label="Ei kiitos" onPress={decline} />
            </View>
            <View style={styles.twoThirds}>
              <CardButton label="Kutsu kaveri" onPress={() => void invite()} busy={inviting} filled />
            </View>
          </View>
        </>
      ) : card.kind === "free" ? (
        <CardButton label="Näytä kartalla" onPress={showMap} />
      ) : null}

      {/* A quiet line rather than a button: it was a wide blue one under the
          timetable, the loudest thing on a page it made longer, for something
          that is wanted once a day at most. */}
      {lockScreen ? (
        <Pressable
          onPress={lockScreen.start}
          disabled={lockScreen.busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: lockScreen.busy, busy: lockScreen.busy }}
          hitSlop={10}
          rippleRadius={radii.sm}
          style={({ pressed }) => [styles.lockScreen, (pressed || lockScreen.busy) && styles.pressed]}
        >
          <PlatformSymbol ios="lock.iphone" android="lock" size={15} tintColor={theme.textMuted} />
          <AppText variant="meta" color="textMuted">
            Näytä lukitusnäytöllä
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * When school goes on after a holiday, at the end of the page's title row. Not
 * a card: it says the same thing for weeks, and as one it took the top of a
 * page that has nothing else on it.
 *
 * The large title is the system's, so this is drawn up into the row it takes
 * above the scroll view's content, and scrolls away with it. Two short lines,
 * as the three-day title "28.12.–30.12." leaves room for no more. Android's title is in the
 * bar itself, so there it is one line under the bar.
 */
export function BreakNote({ card }: { card: BreakCard }) {
  const date = parseLocalISO(card.iso);
  const day = date ? `${weekdayLabel(date).slice(0, 2).toLocaleLowerCase("fi-FI")} ${shortDateLabel(date)}` : "";
  const when = [day, `klo ${finnishClock(card.start)}`].filter(Boolean).join(" ");
  return (
    <View
      accessible
      accessibilityLabel={`Koulu jatkuu ${when}`}
      style={Platform.OS === "ios" ? styles.besideTitle : styles.underBar}
    >
      <AppText variant="caption" color="textMuted" numberOfLines={1} maxFontSizeMultiplier={1.2}>
        Koulu jatkuu
      </AppText>
      <AppText variant="meta" numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.when}>
        {when}
      </AppText>
    </View>
  );
}

export function CardButton({
  label,
  onPress,
  busy = false,
  filled = false,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  filled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: filled ? theme.accent : theme.accentTint },
        (pressed || busy) && styles.pressed,
      ]}
    >
      <AppText variant="rowTitle" color="accent" style={filled && { color: colors.textOnDark }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** The row iOS gives a large title, under the bar's buttons. */
const LARGE_TITLE_ROW = 52;

const styles = StyleSheet.create({
  besideTitle: {
    position: "absolute",
    top: -LARGE_TITLE_ROW,
    right: 16,
    height: LARGE_TITLE_ROW,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  underBar: { flexDirection: "row", alignItems: "baseline", gap: 6, paddingHorizontal: 16, marginBottom: 10 },
  when: { ...fonts.semiBold, fontVariant: ["tabular-nums"] },
  card: { marginHorizontal: 16, marginBottom: 14, padding: 14, borderRadius: radii.xl, borderCurve: "continuous" },
  headingRow: { flexDirection: "row", alignItems: "baseline", gap: 10 },
  title: { flex: 1, ...fonts.semiBold },
  trailing: { flexShrink: 0, fontVariant: ["tabular-nums"] },
  detail: { marginTop: 3 },
  together: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  togetherText: { flex: 1 },
  lockScreen: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6, marginTop: 10 },
  buttons: { flexDirection: "row", gap: 10 },
  third: { flex: 1 },
  twoThirds: { flex: 2 },
  button: {
    marginTop: 12,
    minHeight: 40,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    // Narrow, so that "Ei kiitos" fits a third of a small phone on one line.
    paddingHorizontal: 10,
  },
  pressed: { opacity: 0.6 },
});
