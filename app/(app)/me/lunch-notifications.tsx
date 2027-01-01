import { PlatformSymbol } from "@/components/PlatformSymbol";
import { AppText, Row, Surface, useNativeHeader, useTheme } from "@/components/ui";
import {
  getLunchNudgeSettings,
  sendTestLunchNudge,
  setLunchDiet,
  setLunchNudgeChoice,
  type LunchNudgeSettings,
} from "@/lib/lunchNudge";
import { LUNCH_NUDGE_PRIVACY, LUNCH_NUDGE_TIMES, type LunchDiet, type LunchNudgeChoice } from "@/lib/lunchNudgeCore";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";

const CHOICES: readonly (readonly [LunchNudgeChoice, string, string?])[] = [
  ["off", "Ei ilmoituksia"],
  ["weekly", "Kerran viikossa", LUNCH_NUDGE_TIMES.weekly],
  ["daily", "Joka koulupäivä", LUNCH_NUDGE_TIMES.daily],
];

const DIETS: readonly (readonly [LunchDiet, string, string?])[] = [
  ["all", "Kaikki ruoat"],
  ["vegetarian", "Vain kasvisruoat"],
  ["vegan", "Vain vegaaniset", "Compassin Veg-merkinnän mukaan"],
];

function ChoiceRow({ label, detail, chosen, onPress }: {
  label: string;
  detail?: string;
  chosen: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Row
      onPress={onPress}
      chevron={false}
      accessibilityLabel={[label, detail, chosen && "valittu"].filter(Boolean).join(", ")}
    >
      <View style={styles.text}>
        <AppText variant="rowTitle">{label}</AppText>
        {detail ? (
          <AppText variant="meta" color="textMuted" style={styles.detail}>
            {detail}
          </AppText>
        ) : null}
      </View>
      {chosen ? <PlatformSymbol ios="checkmark" android="check" size={18} tintColor={theme.accent} /> : null}
    </Row>
  );
}

/** How often to be told of the school's food, and of which. Opened from the bell on Kouluruoka. */
export default function LunchNotificationsScreen() {
  const header = useNativeHeader({ title: "Ruoat ilmoituksena" });
  const [settings, setSettings] = useState<LunchNudgeSettings | null>(null);
  const [isDebugMode, setIsDebugMode] = useState(false);

  useEffect(() => {
    void getLunchNudgeSettings().then(setSettings);
    void AsyncStorage.getItem("isDebugMode").then((value) => setIsDebugMode(value === "true"));
  }, []);

  const change = async (next: Partial<LunchNudgeSettings>, save: () => Promise<void>) => {
    if (!settings) return;
    setSettings({ ...settings, ...next });
    try {
      await save();
    } catch (cause) {
      setSettings(settings);
      Alert.alert("Asetusta ei voitu tallentaa", cause instanceof Error ? cause.message : "Yritä uudelleen.");
    }
  };

  const test = async () => {
    try {
      await sendTestLunchNudge();
      setSettings((current) => current && { ...current, choice: null });
      Alert.alert("Ilmoitus tulee 10 sekunnin päästä", "Siirry nyt pois sovelluksesta.");
    } catch (cause) {
      Alert.alert("Ilmoitusta ei voitu lähettää", cause instanceof Error ? cause.message : "Yritä uudelleen.");
    }
  };

  return (
    <>
      <Stack.Screen options={header} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <Surface title="Kuinka usein">
          {CHOICES.map(([value, label, detail]) => (
            <ChoiceRow
              key={value}
              label={label}
              detail={detail}
              chosen={settings?.choice === value}
              onPress={() => void change({ choice: value }, () => setLunchNudgeChoice(value))}
            />
          ))}
        </Surface>
        {settings?.choice === "weekly" || settings?.choice === "daily" ? (
          <Surface title="Mistä ruoista">
            {DIETS.map(([value, label, detail]) => (
              <ChoiceRow
                key={value}
                label={label}
                detail={detail}
                chosen={settings.diet === value}
                onPress={() => void change({ diet: value }, () => setLunchDiet(value))}
              />
            ))}
          </Surface>
        ) : null}
        <AppText variant="meta" color="textMuted" style={styles.footnote}>
          {LUNCH_NUDGE_PRIVACY}
        </AppText>
        {isDebugMode ? (
          <Surface>
            <Row onPress={() => void test()} chevron={false}>
              <AppText variant="body" color="accent">
                Kokeile ensimmäistä ilmoitusta
              </AppText>
            </Row>
          </Surface>
        ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 40 },
  text: { flex: 1 },
  detail: { marginTop: 2 },
  footnote: { marginHorizontal: 20, marginTop: 8 },
});
