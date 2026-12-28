import { Cover } from "@/components/friends/BackgroundLocationPrompt";
import { PlaceDisc } from "@/components/map/MapSheetCards";
import { AppText, Button, Pressable, useTheme } from "@/components/ui";
import { radii, sheet } from "@/constants/theme";
import type { Calendars } from "@/lib/calendarConnection";
import { calendarPromptDue, setCalendarOffered } from "@/lib/calendarPrompt";
import { useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, Keyboard, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarChoices } from "./CalendarChoices";

/** Lets the first screen draw itself before anything is put over it. */
const OPENING_MS = 1500;

/**
 * Suggests the timetable for the phone's calendar, once, some days after the
 * app was taken into use, to a student who has no calendar connected yet.
 */
export function CalendarPrompt() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const inTabs = useSegments()[0] === "(tabs)";
  const [calendars, setCalendars] = useState<Calendars | null>(null);
  const asking = calendars !== null;

  useEffect(() => {
    // While it is on screen, coming back from Google's page must not ask again.
    if (!inTabs || asking) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        calendarPromptDue()
          .then((due) => {
            if (!due || !active || AppState.currentState !== "active") return;
            Keyboard.dismiss();
            setCalendars(due);
          })
          // Offline, most likely. The next opening asks instead.
          .catch(() => undefined);
      }, OPENING_MS);
    };
    look();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") look();
    });
    return () => {
      active = false;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [inTabs, asking]);

  if (!calendars) return null;

  const close = () => {
    setCalendars(null);
    void setCalendarOffered().catch(() => undefined);
  };
  const done = Boolean(calendars.google?.connected || calendars.apple?.added);

  return (
    <Cover onBack={close}>
      <Animated.View
        entering={FadeIn.duration(200)}
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }]}
      />
      <Animated.View
        entering={FadeInDown.duration(260)}
        style={[
          styles.card,
          {
            backgroundColor: theme.card,
            marginTop: insets.top + 12,
            marginBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <ScrollView bounces={false} style={styles.copy} contentContainerStyle={styles.copyContent}>
          <PlaceDisc
            glyph={{ ios: "calendar", android: "calendar_month" }}
            fill={theme.accent}
            tint={theme.map.pinRing}
            size={52}
          />
          <AppText variant="title" style={styles.centred} accessibilityRole="header">
            Lukujärjestys myös kalenteriisi?
          </AppText>
          <AppText color="textSecondary" style={styles.centred}>
            Oppitunnit ja kokeet koko lukuvuodelta. Muutokset päivittyvät itsestään.
          </AppText>
          <View style={styles.choices}>
            <CalendarChoices calendars={calendars} onChange={setCalendars} />
          </View>
        </ScrollView>
        {done ? (
          <View style={styles.done}>
            <Button title="Valmis" onPress={close} />
          </View>
        ) : (
          <Pressable
            onPress={close}
            rippleRadius={radii.pill}
            accessibilityRole="button"
            style={({ pressed }) => [styles.decline, pressed && styles.pressed]}
          >
            <AppText variant="bodySmall" color="textSecondary">
              Ei nyt
            </AppText>
          </Pressable>
        )}
      </Animated.View>
    </Cover>
  );
}

const styles = StyleSheet.create({
  card: {
    flexShrink: 1,
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    borderRadius: sheet.radius,
    borderCurve: "continuous",
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 10,
  },
  copy: { flexGrow: 0, flexShrink: 1 },
  copyContent: { alignItems: "center", gap: 10 },
  centred: { textAlign: "center" },
  choices: { alignSelf: "stretch", marginTop: 12 },
  done: { marginTop: 16, marginBottom: 10 },
  // Small to look at, and still a full finger's height to press.
  decline: {
    alignSelf: "center",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 24,
    marginTop: 8,
  },
  pressed: { opacity: 0.6 },
});
