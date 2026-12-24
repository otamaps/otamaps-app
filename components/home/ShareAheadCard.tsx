import { AppText, useTheme } from "@/components/ui";
import { radii } from "@/constants/theme";
import { shareWeeksAheadSoon } from "@/lib/scheduleAhead";
import { reportHandledError } from "@/lib/sentry";
import { setScheduleAhead } from "@/lib/userPreferences";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { CardButton } from "./TodayCard";

/**
 * Asks a student who shares this week's lessons whether friends may see the
 * next three weeks too. What they agreed to before said "this week", so the
 * wider sharing needs a yes of its own. Asked once: either answer is kept,
 * and the switch for changing it is in the settings.
 *
 * The two answers look the same on purpose, so that neither is the way past
 * the question.
 */
export function ShareAheadCard({ onAnswered }: { onAnswered: () => void }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);

  const answer = async (yes: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await setScheduleAhead(yes);
      onAnswered();
      if (yes) shareWeeksAheadSoon();
    } catch (error) {
      reportHandledError(error, { area: "shared_schedule", operation: "answer_weeks_ahead" });
      Alert.alert("Valintaa ei voitu tallentaa", "Tarkista yhteys ja yritä uudelleen.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.card }]}>
      <AppText variant="rowTitle">Jaetaanko myös tulevat viikot?</AppText>
      <AppText variant="bodySmall" color="textMuted" style={styles.text}>
        Nyt kaverisi näkevät vain tämän viikon tuntisi. Voit jakaa myös kolmen seuraavan viikon tuntien ajat,
        aineet ja luokat. Vain hyväksymäsi kaverit näkevät ne, ja voit muuttaa valintaa asetuksista.
      </AppText>
      <View style={styles.buttons}>
        <View style={styles.button}>
          <CardButton label="Vain tämä viikko" onPress={() => void answer(false)} busy={busy} />
        </View>
        <View style={styles.button}>
          <CardButton label="Jaa myös tulevat" onPress={() => void answer(true)} busy={busy} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginBottom: 14, padding: 14, borderRadius: radii.xl, borderCurve: "continuous" },
  text: { marginTop: 3 },
  buttons: { flexDirection: "row", gap: 10 },
  button: { flex: 1 },
});
