import { PlaceDisc } from "@/components/map/MapSheetCards";
import { PromptCard } from "@/components/PromptCard";
import { AppText, Button, Pressable, SegmentedControl, useTheme } from "@/components/ui";
import { radii } from "@/constants/theme";
import {
  getLunchNudgeExamples,
  getLunchNudgeSettings,
  leaveLunchNudgeQuestion,
  setLunchNudgeChoice,
} from "@/lib/lunchNudge";
import { LUNCH_NUDGE_PRIVACY, LUNCH_NUDGE_TIMES, type LunchDiet, type LunchNudge } from "@/lib/lunchNudgeCore";
import { reportHandledError } from "@/lib/sentry";
import { useEffect, useState } from "react";
import { Image, Keyboard, Linking, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

type Frequency = "weekly" | "daily";

const FREQUENCIES = [
  ["weekly", "Kerran viikossa"],
  ["daily", "Joka koulupäivä"],
] as const;

const DIETS = [
  ["all", "Kaikki"],
  ["vegetarian", "Kasvis"],
  ["vegan", "Vegaani"],
] as const;

// Set by the one prompt in the root layout, so that the tabs can ask without
// holding the question: the lunch page a tap opens lies over them.
let openQuestion: (() => void) | null = null;

/** Asks whether to go on telling about the school's food, and how often. */
export function askAboutLunchNudges() {
  openQuestion?.();
}

/**
 * The question that follows the first lunch notification. It shows what the
 * next one would look like, with the caterer's real food, so that the choice
 * is between two things seen and not between two words.
 */
export function LunchNudgePrompt() {
  const theme = useTheme();
  const [asking, setAsking] = useState(false);
  const [frequency, setFrequency] = useState<Frequency>("weekly");
  const [diet, setDiet] = useState<LunchDiet>("all");
  const [exampleFor, setExampleFor] = useState<
    ((choice: Frequency, diet: LunchDiet) => LunchNudge | null) | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    openQuestion = () => {
      // Fetched first, or the card would grow under the finger. Without a
      // menu it asks all the same.
      void Promise.all([
        getLunchNudgeExamples().catch(() => null),
        getLunchNudgeSettings(),
      ]).then(([next, settings]) => {
          Keyboard.dismiss();
          // Wrapped, as a state setter calls a function it is given.
          setExampleFor(() => next);
          setDiet(settings.diet);
          setFrequency("weekly");
          setProblem(null);
          setAsking(true);
        });
    };
    return () => {
      openQuestion = null;
    };
  }, []);

  if (!asking) return null;

  const accept = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await setLunchNudgeChoice(frequency, diet);
      setAsking(false);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Yritä uudelleen.");
    } finally {
      setBusy(false);
    }
  };

  const decline = () => {
    setAsking(false);
    setLunchNudgeChoice("off").catch((error) =>
      reportHandledError(error, { area: "lunch_nudge", operation: "decline" }),
    );
  };

  const leave = () => {
    setAsking(false);
    void leaveLunchNudgeQuestion().catch(() => undefined);
  };

  const example = exampleFor?.(frequency, diet);

  return (
    <PromptCard onBack={busy ? undefined : leave}>
      <ScrollView bounces={false} style={styles.copy} contentContainerStyle={styles.copyContent}>
        <PlaceDisc
          glyph={{ ios: "fork.knife", android: "restaurant" }}
          fill={theme.lunchFill}
          tint={theme.lunchText}
          size={52}
        />
        <AppText variant="title" style={styles.centred} accessibilityRole="header">
          Haluatko kouluruoat jatkossakin?
        </AppText>
        <AppText color="textSecondary" style={styles.centred}>
          Kerromme etukäteen, mitä koulussa on ruokana.
        </AppText>

        <AppText variant="rowTitle" style={styles.label}>
          Mistä ruoista kerromme?
        </AppText>
        <SegmentedControl value={diet} onChange={setDiet} options={DIETS} style={styles.frequency} />
        <AppText variant="rowTitle" style={styles.label}>
          Kuinka usein?
        </AppText>
        <SegmentedControl
          value={frequency}
          onChange={setFrequency}
          options={FREQUENCIES}
          style={styles.frequency}
        />

        {example ? (
          <View style={[styles.stage, { backgroundColor: theme.bg }]}>
            <View
              accessible
              accessibilityLabel={`Esimerkki ilmoituksesta. ${example.title}. ${example.body}`}
              style={[styles.notification, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Image source={require("../../assets/icons/icon.png")} style={styles.icon} />
              {/* A new one for each choice, so that the text changes over
                  softly. The card keeps its height, as both have two lines. */}
              <Animated.View
                key={`${frequency}-${diet}`}
                entering={FadeIn.duration(220)}
                exiting={FadeOut.duration(80)}
                style={styles.notificationText}
              >
                <AppText variant="rowTitle" numberOfLines={1}>
                  {example.title}
                </AppText>
                <AppText variant="bodySmall" color="textSecondary" numberOfLines={2} style={styles.body}>
                  {example.body}
                </AppText>
              </Animated.View>
            </View>
          </View>
        ) : null}

        <AppText variant="meta" color="textMuted" style={styles.centred} accessibilityLiveRegion="polite">
          {LUNCH_NUDGE_TIMES[frequency]}
        </AppText>
        <AppText variant="caption" color="textMuted" style={styles.centred}>
          {LUNCH_NUDGE_PRIVACY}
        </AppText>

        {problem ? (
          <View style={styles.problem} accessibilityLiveRegion="polite">
            <AppText variant="bodySmall" color="danger" style={styles.centred}>
              {problem}
            </AppText>
            <Pressable onPress={() => void Linking.openSettings()} hitSlop={8} accessibilityRole="button">
              <AppText variant="rowTitle" color="accent">
                Avaa asetukset
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.buttons}>
        <Button title="Jatka ilmoituksia" onPress={() => void accept()} loading={busy} />
        <Pressable
          onPress={decline}
          rippleRadius={radii.pill}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          style={({ pressed }) => [styles.decline, (pressed || busy) && styles.pressed]}
        >
          <AppText variant="bodySmall" color="textSecondary">
            Ei kiitos
          </AppText>
        </Pressable>
      </View>
    </PromptCard>
  );
}

const styles = StyleSheet.create({
  copy: { flexGrow: 0, flexShrink: 1 },
  copyContent: { alignItems: "center", gap: 10 },
  centred: { textAlign: "center" },
  label: { alignSelf: "flex-start", marginTop: 8 },
  frequency: { alignSelf: "stretch", paddingHorizontal: 0 },
  // The notification lies on the page's colour, as it does on a Lock Screen.
  stage: { alignSelf: "stretch", padding: 14, borderRadius: radii.xl, borderCurve: "continuous" },
  notification: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: radii.lg,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: { width: 38, height: 38, borderRadius: 9, borderCurve: "continuous" },
  notificationText: { flex: 1 },
  body: { marginTop: 1, minHeight: 40 },
  problem: { alignItems: "center", gap: 6, marginTop: 4 },
  buttons: { gap: 4, marginTop: 20 },
  // Small to look at, and still a full finger's height to press.
  decline: { alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 24 },
  pressed: { opacity: 0.6 },
});
