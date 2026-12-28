import { AppText, Pressable, useTheme } from "@/components/ui";
import { radii } from "@/constants/theme";
import {
  type Calendars,
  connectAppleCalendar,
  connectCalendar,
  getCalendars,
  openAppleSubscription,
} from "@/lib/calendarConnection";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, StyleSheet, View } from "react-native";
import { agreeToStorePassword, calendarProblem } from "./calendarActions";

type Kind = "apple" | "google";

/**
 * A button for each calendar the timetable can go to. Used by the onboarding
 * and by the question that comes some days later.
 */
export function CalendarChoices({
  calendars,
  onChange,
}: {
  calendars: Calendars;
  onChange: (calendars: Calendars) => void;
}) {
  const [work, setWork] = useState<Kind | null>(null);
  const { apple, google } = calendars;

  // Subscribing happens in the phone's calendar, which tells the app nothing.
  // So the server is asked on the way back whether the phone fetched it.
  const waiting = Boolean(apple?.connected && !apple.added);
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  });
  useEffect(() => {
    if (!waiting) return;
    let active = true;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      getCalendars()
        .then((next) => {
          if (active) changed.current(next);
        })
        .catch(() => undefined);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [waiting]);

  const run = async (kind: Kind, action: () => Promise<Calendars>) => {
    setWork(kind);
    try {
      onChange(await action());
    } catch (failure) {
      Alert.alert("Kalenteri", calendarProblem(failure, `connect_${kind}`));
    } finally {
      setWork(null);
    }
  };

  const addApple = () => {
    // The password is stored already: only the phone's own question is left.
    if (apple?.connected) {
      void run("apple", async () => {
        await openAppleSubscription(apple);
        return calendars;
      });
      return;
    }
    agreeToStorePassword(
      () => void run("apple", async () => ({ ...calendars, apple: await connectAppleCalendar() })),
    );
  };

  const addGoogle = () =>
    agreeToStorePassword(
      () =>
        void run("google", async () => ({
          ...calendars,
          google: (await connectCalendar()) ?? google,
        })),
    );

  return (
    <View style={styles.choices}>
      {apple ? (
        <Choice
          icon="logo-apple"
          title="Apple Kalenteri"
          description={
            apple.added
              ? "Lisätty puhelimesi kalenteriin."
              : apple.connected
                ? "Hyväksy vielä tilaus Kalenteri-apissa."
                : "Puhelimen oma kalenteri. Muutokset näkyvät viiveellä."
          }
          done={apple.added}
          busy={work === "apple"}
          disabled={work !== null}
          onPress={addApple}
        />
      ) : null}
      {google ? (
        <Choice
          icon="logo-google"
          title="Google Kalenteri"
          description={
            google.connected
              ? "Yhdistetty Google-tiliisi."
              : "Muutokset näkyvät noin puolessa tunnissa."
          }
          done={google.connected}
          busy={work === "google"}
          disabled={work !== null}
          onPress={addGoogle}
        />
      ) : null}
    </View>
  );
}

function Choice({
  icon,
  title,
  description,
  done,
  busy,
  disabled,
  onPress,
}: {
  icon: "logo-apple" | "logo-google";
  title: string;
  description: string;
  done: boolean;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const inactive = done || disabled;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${description}`}
      accessibilityState={{ disabled: inactive, busy, selected: done }}
      style={({ pressed }) => [
        styles.choice,
        { backgroundColor: theme.card, borderColor: done ? theme.accent : theme.border },
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={26} color={theme.text} />
      <View style={styles.text}>
        <AppText variant="rowTitle">{title}</AppText>
        <AppText variant="meta" color="textSecondary">
          {description}
        </AppText>
      </View>
      {busy ? (
        <ActivityIndicator color={theme.accent} />
      ) : (
        <Ionicons
          name={done ? "checkmark-circle" : "add-circle-outline"}
          size={24}
          color={theme.accent}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choices: { gap: 12, alignSelf: "stretch" },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: radii.xl,
    borderCurve: "continuous",
    borderWidth: 1.5,
  },
  text: { flex: 1, gap: 3 },
  pressed: { opacity: 0.7 },
});
