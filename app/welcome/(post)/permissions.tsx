import { CalendarChoices } from "@/components/calendar/CalendarChoices";
import { Pressable } from "@/components/ui";
import { generateCode } from "@/components/functions/codeGen";
import {
  isBLEBackgroundEnabled,
  setBLEBackgroundEnabled,
  stopBLEBackgroundService,
} from "@/lib/bleBackgroundManager";
import { type Calendars, calendarsToOffer } from "@/lib/calendarConnection";
import { requestBleTrackingPermissions } from "@/lib/blePermissions";
import { setBackgroundLocationAnswered } from "@/lib/friendSharing";
import {
  startForegroundTracking,
  stopAllTracking,
} from "@/lib/bleTrackingRuntime";
import { supabase } from "@/lib/supabase";
import { shareWeeksAheadSoon } from "@/lib/scheduleAhead";
import {
  clearSharedWeeklySchedules,
  syncSharedWeeklySchedule,
} from "@/lib/sharedSchedule";
import {
  getScheduleAhead,
  getUserPreferences,
  saveOnboardingChoices,
  setScheduleAhead,
  updateConsentChoices,
} from "@/lib/userPreferences";
import { fetchSchedule } from "@/lib/wilma/graphqlClient";
import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
// Not React Native's own, which is a plain View on Android: the progress bar
// lay under the clock there, and "Jatka" under the navigation buttons.
import { SafeAreaView } from "react-native-safe-area-context";
import { fonts } from "@/constants/typography";

const COLORS = [
  "#fb2c36",
  "#ff6900",
  "#f0b100",
  "#00c950",
  "#00bba7",
  "#2b7fff",
  "#615fff",
  "#ad46ff",
  "#f6339a",
];

const STEPS = ["Profiili", "Tietosuoja", "Sisäpaikannus", "Taustakäyttö", "Ilmoitukset"];
const BACKGROUND_STEP = 3;
const NOTIFICATIONS_STEP = 4;
/** Only for those the server can make a calendar for, and who have none yet. */
const CALENDAR_STEP = 5;

type PermissionState = "idle" | "loading" | "granted" | "denied";

type SaveStage = "profile" | "preferences";

type OnboardingTheme = {
  background: string;
  surface: string;
  text: string;
  secondaryText: string;
  label: string;
  border: string;
  inputBackground: string;
  lockedBackground: string;
  lockedText: string;
  progressInactive: string;
  infoBackground: string;
  infoText: string;
  success: string;
  switchOffTrack: string;
  switchOnTrack: string;
  switchThumb: string;
};

const LIGHT_THEME: OnboardingTheme = {
  background: "#FFFFFF",
  surface: "#FFFFFF",
  text: "#101828",
  secondaryText: "#667085",
  label: "#344054",
  border: "#E4E7EC",
  inputBackground: "#F8FAFC",
  lockedBackground: "#F2F4F7",
  lockedText: "#475467",
  progressInactive: "#EAECF0",
  infoBackground: "#F2F4F7",
  infoText: "#475467",
  success: "#067647",
  switchOffTrack: "#667085",
  switchOnTrack: "#3478F5",
  switchThumb: "#FFFFFF",
};

const DARK_THEME: OnboardingTheme = {
  background: "#18191B",
  surface: "#232427",
  text: "#FFFFFF",
  secondaryText: "#B3B3B3",
  label: "#D0D5DD",
  border: "#2E3034",
  inputBackground: "#232427",
  lockedBackground: "#232427",
  lockedText: "#D0D5DD",
  progressInactive: "#475467",
  infoBackground: "#232427",
  infoText: "#D0D5DD",
  success: "#6CE9A6",
  switchOffTrack: "#667085",
  switchOnTrack: "#3478F5",
  switchThumb: "#FFFFFF",
};

const SAVE_STAGE_MESSAGES: Record<SaveStage, string> = {
  profile: "Profiilitietoja ei voitu tallentaa. Yritä hetken kuluttua uudelleen.",
  preferences:
    "Tietosuoja-asetuksia ei voitu tallentaa. Yritä hetken kuluttua uudelleen.",
};

export default function PermissionsScreen() {
  const isDark = useColorScheme() === "dark";
  const theme = isDark ? DARK_THEME : LIGHT_THEME;
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isWilmaProfile, setIsWilmaProfile] = useState(false);
  const [name, setName] = useState("");
  const [userClass, setUserClass] = useState("");
  const [color, setColor] = useState("#2b7fff");
  const [friendLocation, setFriendLocation] = useState(false);
  const [shareSchedule, setShareSchedule] = useState(false);
  // `null` where the server cannot keep the answer yet, and it is not asked.
  const [shareAhead, setShareAhead] = useState<boolean | null>(null);
  const [anonymousAnalytics, setAnonymousAnalytics] = useState(false);
  // `null` until it is answered. It was a switch that began as off, and people
  // went past it without noticing that they had chosen anything.
  const [backgroundTracking, setBackgroundTracking] = useState<boolean | null>(null);
  const [notifications, setNotifications] = useState(false);
  const [indoorPermission, setIndoorPermission] =
    useState<PermissionState>("idle");

  // `null` until the server has said that there is one to offer.
  const [calendars, setCalendars] = useState<Calendars | null>(null);

  const trackingPurposeEnabled = friendLocation || anonymousAnalytics;
  const steps = calendars ? [...STEPS, "Kalenteri"] : STEPS;

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [preferences, sessionResult, ahead] = await Promise.all([
          getUserPreferences({ forceRefresh: true }),
          supabase.auth.getSession(),
          getScheduleAhead().catch(() => "unsupported" as const),
        ]);
        const user = sessionResult.data.session?.user;
        if (!user) throw new Error("Käyttäjä ei ole kirjautunut sisään.");
        const { data, error } = await supabase
          .from("users")
          .select("name,class,color")
          .eq("id", user.id)
          .maybeSingle();
        if (error) throw error;
        if (cancelled) return;
        setIsWilmaProfile(preferences.profile_source === "wilma");
        setName(
          data?.name ||
            user.user_metadata?.full_name ||
            user.email?.split("@")[0] ||
            ""
        );
        setUserClass(data?.class || user.user_metadata?.class || "");
        setColor(data?.color || user.user_metadata?.color || "#2b7fff");
        setFriendLocation(preferences.friend_location_enabled);
        setShareSchedule(preferences.schedule_sharing_enabled);
        setShareAhead(ahead === "unsupported" ? null : ahead === "yes");
        setAnonymousAnalytics(preferences.anonymous_analytics_enabled);
        if (preferences.background_tracking_enabled) setBackgroundTracking(true);
      } catch (error) {
        Alert.alert(
          "Onboardingia ei voitu avata",
          error instanceof Error ? error.message : "Yritä hetken kuluttua uudelleen."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    // Not waited for: without an answer the round simply ends a step earlier.
    calendarsToOffer()
      .then((offer) => {
        if (!cancelled) setCalendars(offer);
      })
      .catch((error) => console.warn("Calendar offer failed", error));
    return () => {
      cancelled = true;
    };
  }, []);

  const requestIndoorPermission = async () => {
    setIndoorPermission("loading");
    const permission = await requestBleTrackingPermissions(false);
    if (!permission.success) {
      setIndoorPermission("denied");
      return;
    }
    const started = await startForegroundTracking();
    setIndoorPermission(started.success ? "granted" : "denied");
  };

  const saveProfile = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) throw new Error("Käyttäjä ei ole kirjautunut sisään.");
    if (!name.trim()) throw new Error("Nimi puuttuu.");

    const profileUpdate = isWilmaProfile
      ? { color, updated_at: new Date().toISOString() }
      : {
          name: name.trim(),
          class: userClass.trim(),
          color,
          updated_at: new Date().toISOString(),
        };
    const { error: profileError } = await supabase
      .from("users")
      .update(profileUpdate)
      .eq("id", session.user.id);
    if (profileError) throw profileError;

    const metadata = isWilmaProfile
      ? { color }
      : {
          full_name: name.trim(),
          class: userClass.trim(),
          color,
          code: session.user.email ? generateCode(session.user.email) : undefined,
        };
    const { error: metadataError } = await supabase.auth.updateUser({
      data: metadata,
    });
    if (metadataError) throw metadataError;
  };

  // Captured once, at mount: true when this screen was pushed on top of
  // Settings, false on the first-launch pass where skipping is not offered.
  const [canLeave] = useState(() => router.canDismiss());

  // Onboarding is reached two ways: replaced onto the root on first launch, and
  // pushed on top of Settings when re-run. From the pushed stack a bare
  // `replace` swaps the screen inside that stack and leaves nothing rendered,
  // so unwind it first.
  const leaveOnboarding = () => {
    if (router.canDismiss()) router.dismissAll();
    router.replace("/home");
  };

  const finishOnboarding = async () => {
    setSaving(true);
    let saveStage: SaveStage = "profile";
    try {
      await saveProfile();
      saveStage = "preferences";
      await saveOnboardingChoices({
        friend_location_enabled: friendLocation,
        schedule_sharing_enabled: shareSchedule,
        anonymous_analytics_enabled: anonymousAnalytics,
        background_tracking_enabled:
          trackingPurposeEnabled && backgroundTracking === true,
      });

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!friendLocation && session) {
        await supabase.from("locations").delete().eq("user_id", session.user.id);
      }
      if (!shareSchedule) {
        await clearSharedWeeklySchedules();
      } else {
        if (shareAhead !== null) {
          await setScheduleAhead(shareAhead);
          if (shareAhead) shareWeeksAheadSoon();
        }
        try {
          const schedule = await fetchSchedule(undefined, { forceRefresh: true });
          await syncSharedWeeklySchedule(schedule.schedule);
        } catch (syncError) {
          console.warn("Shared schedule onboarding sync failed", syncError);
          Alert.alert(
            "Lukujärjestys jaetaan myöhemmin",
            "Jakaminen on päällä. Lukujärjestys synkronoidaan seuraavan kerran, kun avaat Tänään-välilehden."
          );
        }
      }

      // Only what was answered about friends: with nothing but the crowd
      // estimates on, the question about friends has not come up yet.
      let backgroundAnswered = friendLocation && backgroundTracking !== null;
      if (!trackingPurposeEnabled) {
        await stopBLEBackgroundService();
        await stopAllTracking(true);
      } else if (backgroundTracking) {
        const result = await setBLEBackgroundEnabled(true);
        if (!result?.success) {
          // Stopped as well as unsaved: with Bluetooth off the scan stays
          // armed, and would start by itself later on.
          await setBLEBackgroundEnabled(false);
          await updateConsentChoices({
            background_tracking_enabled: false,
          });
          backgroundAnswered = false;
          Alert.alert(
            "Taustapaikannus jäi pois päältä",
            "Voit antaa tarvittavat oikeudet myöhemmin asetuksista."
          );
        }
      } else if (await isBLEBackgroundEnabled()) {
        // On from an earlier round and now declined. Starting the foreground
        // scan leaves a running background one as it is, so it has to be
        // stopped by name; this starts the foreground one after.
        await setBLEBackgroundEnabled(false);
      } else if (indoorPermission === "granted") {
        await startForegroundTracking();
      }

      if (backgroundAnswered) {
        await setBackgroundLocationAnswered().catch(() => undefined);
      }

      if (notifications) {
        await Notifications.requestPermissionsAsync();
      }

      // Everything above is saved by now, so leaving for Google's page or for
      // the phone's calendar, and not coming back, loses nothing.
      if (calendars) setStep(CALENDAR_STEP);
      else leaveOnboarding();
    } catch (error) {
      console.error(`[onboarding] ${saveStage} save failed`, error);
      Alert.alert(
        "Tietoja ei voitu tallentaa",
        error instanceof Error && error.message
          ? error.message
          : SAVE_STAGE_MESSAGES[saveStage]
      );
    } finally {
      setSaving(false);
    }
  };

  const renderStep = () => {
    if (step === 0) {
      return (
        <>
          <Ionicons name="person-circle-outline" size={54} color="#3478F5" />
          <Text style={[styles.title, { color: theme.text }]}>Tarkista profiilisi</Text>
          <Text style={[styles.description, { color: theme.secondaryText }]}>
            {isWilmaProfile
              ? "Nimi ja luokka tulevat Wilmasta eikä niitä voi muuttaa OtaMapsissa."
              : "Voit muuttaa nimeä ja luokkaa myöhemmin profiiliasetuksista."}
          </Text>
          <Text style={[styles.label, { color: theme.label }]}>Nimi</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            editable={!isWilmaProfile}
            selectionColor="#3478F5"
            keyboardAppearance={isDark ? "dark" : "light"}
            style={[
              styles.input,
              {
                backgroundColor: theme.inputBackground,
                borderColor: theme.border,
                color: theme.text,
              },
              isWilmaProfile && {
                backgroundColor: theme.lockedBackground,
                color: theme.lockedText,
              },
            ]}
          />
          <Text style={[styles.label, { color: theme.label }]}>Luokka</Text>
          <TextInput
            value={userClass}
            onChangeText={(value) => setUserClass(value.toUpperCase())}
            editable={!isWilmaProfile}
            selectionColor="#3478F5"
            keyboardAppearance={isDark ? "dark" : "light"}
            style={[
              styles.input,
              {
                backgroundColor: theme.inputBackground,
                borderColor: theme.border,
                color: theme.text,
              },
              isWilmaProfile && {
                backgroundColor: theme.lockedBackground,
                color: theme.lockedText,
              },
            ]}
            autoCapitalize="characters"
          />
          {isWilmaProfile && (
            <View style={styles.verifiedRow}>
              <Ionicons name="checkmark-circle" size={18} color={theme.success} />
              <Text style={[styles.verifiedText, { color: theme.success }]}>Wilman vahvistamat tiedot</Text>
            </View>
          )}
          <Text style={[styles.label, { color: theme.label }]}>Profiilin väri</Text>
          <View style={styles.colors}>
            {COLORS.map((option) => (
              <Pressable
                key={option}
                onPress={() => setColor(option)}
                style={[
                  styles.color,
                  { backgroundColor: option },
                  color === option && [
                    styles.selectedColor,
                    { borderColor: theme.background },
                  ],
                ]}
              >
                {color === option && (
                  <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                )}
              </Pressable>
            ))}
          </View>
        </>
      );
    }

    if (step === 1) {
      return (
        <>
          <Ionicons name="shield-checkmark-outline" size={54} color="#3478F5" />
          <Text style={[styles.title, { color: theme.text }]}>Valitse, mihin sijaintia käytetään</Text>
          <Text style={[styles.description, { color: theme.secondaryText }]}>
            Valinnat ovat vapaaehtoisia ja voit muuttaa niitä asetuksista.
          </Text>
          <ChoiceRow
            title="Sijainti kavereille"
            description="Tallentaa sijaintisi käyttäjätiliisi ja näyttää sen vain hyväksytyille kavereillesi."
            value={friendLocation}
            onValueChange={setFriendLocation}
            theme={theme}
          />
          <ChoiceRow
            title="Viikkolukujärjestys kavereille"
            description="Jaa tämän viikon oppituntien ajat, aineet ja luokat vain hyväksytyille kavereillesi. Viestejä, poissaoloja tai kokeita ei jaeta."
            value={shareSchedule}
            onValueChange={setShareSchedule}
            theme={theme}
          />
          {shareSchedule && shareAhead !== null ? (
            <ChoiceRow
              title="Myös tulevat viikot"
              description="Jaa lisäksi kolmen seuraavan viikon oppitunnit samoille kavereille."
              value={shareAhead}
              onValueChange={setShareAhead}
              theme={theme}
            />
          ) : null}
          <ChoiceRow
            title="Anonyymit ruuhka-arviot"
            description="Lähettää vain karkean tila- ja aikatiedon esimerkiksi ruokalan jonon arviointiin. Käyttäjätunnusta, luokkaa tai tarkkaa sijaintia ei tallenneta."
            value={anonymousAnalytics}
            onValueChange={setAnonymousAnalytics}
            theme={theme}
          />
        </>
      );
    }

    if (step === 2) {
      return (
        <>
          <Ionicons name="bluetooth-outline" size={54} color="#3478F5" />
          <Text style={[styles.title, { color: theme.text }]}>Sisäpaikannus</Text>
          <Text style={[styles.description, { color: theme.secondaryText }]}>
            OtaMaps tunnistaa koulun Bluetooth-majakoita. Paikannusta käytetään vain valitsemiisi tarkoituksiin.
          </Text>
          {!trackingPurposeEnabled ? (
            <View style={[styles.infoBox, { backgroundColor: theme.infoBackground }]}>
              <Text style={[styles.infoText, { color: theme.infoText }]}>
                Et valinnut sijaintia käyttäviä ominaisuuksia, joten oikeuksia ei pyydetä.
              </Text>
            </View>
          ) : (
            <Pressable
              style={styles.permissionButton}
              onPress={() => void requestIndoorPermission()}
              disabled={indoorPermission === "loading"}
            >
              {indoorPermission === "loading" ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.permissionButtonText}>
                  {indoorPermission === "granted"
                    ? "Oikeus annettu"
                    : indoorPermission === "denied"
                      ? "Yritä uudelleen"
                      : "Salli sisäpaikannus"}
                </Text>
              )}
            </Pressable>
          )}
        </>
      );
    }

    if (step === BACKGROUND_STEP) {
      const answer = (yes: boolean) => {
        setBackgroundTracking(yes);
        setStep(BACKGROUND_STEP + 1);
      };
      return (
        <>
          <Ionicons name="location-outline" size={54} color="#3478F5" />
          <Text style={[styles.title, { color: theme.text }]}>
            {friendLocation
              ? "Päivitetäänkö sijaintisi myös taustalla?"
              : "Sallitaanko taustapaikannus?"}
          </Text>
          <Text style={[styles.description, { color: theme.secondaryText }]}>
            {friendLocation
              ? "Kaverit näkevät sijaintisi, vaikka puhelin on taskussa eikä OtaMaps ole auki."
              : "OtaMaps tunnistaa läheisiä majakoita, vaikka puhelin on taskussa eikä sovellus ole auki."}
          </Text>
          {trackingPurposeEnabled ? (
            <View style={styles.answers}>
              <AnswerButton
                label="Ota käyttöön"
                chosen={backgroundTracking === true}
                onPress={() => answer(true)}
                theme={theme}
              />
              <AnswerButton
                label="Ei nyt"
                chosen={backgroundTracking === false}
                onPress={() => answer(false)}
                theme={theme}
              />
            </View>
          ) : (
            <View style={[styles.infoBox, { backgroundColor: theme.infoBackground }]}>
              <Text style={[styles.infoText, { color: theme.infoText }]}>
                Et valinnut sijaintia käyttäviä ominaisuuksia, joten sijaintiasi ei päivitetä.
              </Text>
            </View>
          )}
        </>
      );
    }

    if (step === CALENDAR_STEP && calendars) {
      return (
        <>
          <Ionicons name="calendar-outline" size={54} color="#3478F5" />
          <Text style={[styles.title, { color: theme.text }]}>Lukujärjestys kalenteriisi</Text>
          <Text style={[styles.description, { color: theme.secondaryText }]}>
            Oppitunnit ja kokeet koko lukuvuodelta. Muutokset päivittyvät itsestään. Voit tehdä tämän myös myöhemmin asetuksista.
          </Text>
          <CalendarChoices calendars={calendars} onChange={setCalendars} />
        </>
      );
    }

    return (
      <>
        <Ionicons name="notifications-outline" size={54} color="#3478F5" />
        <Text style={[styles.title, { color: theme.text }]}>Ilmoitukset</Text>
        <Text style={[styles.description, { color: theme.secondaryText }]}>
          Tarvitaan, jos haluat ilmoituksen uusista Wilma-viesteistä. Ne otetaan käyttöön asetuksista. Voit jatkaa myös ilman ilmoituksia.
        </Text>
        <ChoiceRow
          title="Salli ilmoitukset"
          description="Käyttöjärjestelmä pyytää vielä vahvistuksen."
          value={notifications}
          onValueChange={setNotifications}
          theme={theme}
        />
      </>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.loading, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color="#3478F5" />
      </SafeAreaView>
    );
  }

  // The two buttons are the way on from this step until one is chosen.
  const awaitsAnswer =
    step === BACKGROUND_STEP && trackingPurposeEnabled && backgroundTracking === null;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      {canLeave && (
        <View style={styles.topBar}>
          <Pressable
            onPress={leaveOnboarding}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Sulje onboarding"
          >
            <Ionicons name="close" size={24} color={theme.secondaryText} />
          </Pressable>
        </View>
      )}
      <View style={styles.progress}>
        {steps.map((label, index) => (
          <View key={label} style={styles.progressItem}>
            <View
              style={[
                styles.progressDot,
                { backgroundColor: theme.progressInactive },
                index <= step && styles.progressDotActive,
              ]}
            />
          </View>
        ))}
      </View>
      <Text style={[styles.stepLabel, { color: theme.secondaryText }]}>
        {step + 1}/{steps.length} · {steps[step]}
      </Text>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {renderStep()}
      </ScrollView>
      <View
        style={[
          styles.footer,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.border,
          },
        ]}
      >
        <Pressable
          style={styles.backButton}
          onPress={() => setStep((value) => Math.max(0, value - 1))}
          disabled={step === 0 || step === CALENDAR_STEP || saving}
        >
          <Text
            style={[
              styles.backText,
              { color: theme.secondaryText },
              (step === 0 || step === CALENDAR_STEP) && styles.disabledText,
            ]}
          >
            Takaisin
          </Text>
        </Pressable>
        <Pressable
          style={[styles.nextButton, (saving || awaitsAnswer) && styles.disabledButton]}
          onPress={() =>
            step === CALENDAR_STEP
              ? leaveOnboarding()
              : step === NOTIFICATIONS_STEP
                ? void finishOnboarding()
                : setStep((value) => value + 1)
          }
          disabled={saving || awaitsAnswer}
          accessibilityRole="button"
          accessibilityState={{ disabled: saving || awaitsAnswer, busy: saving }}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.nextText}>
              {step === steps.length - 1 ? "Aloita" : "Jatka"}
            </Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/**
 * One of two answers to a question. They look the same until one is chosen,
 * so that neither is simply the way past the question.
 */
function AnswerButton({
  label,
  chosen,
  onPress,
  theme,
}: {
  label: string;
  chosen: boolean;
  onPress: () => void;
  theme: OnboardingTheme;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: chosen }}
      style={({ pressed }) => [
        styles.answer,
        { backgroundColor: theme.surface, borderColor: chosen ? theme.switchOnTrack : theme.border },
        pressed && styles.answerPressed,
      ]}
    >
      <Text style={[styles.choiceTitle, { color: theme.text }]}>{label}</Text>
      {chosen ? <Ionicons name="checkmark-circle" size={22} color={theme.switchOnTrack} /> : null}
    </Pressable>
  );
}

function ChoiceRow({
  title,
  description,
  value,
  onValueChange,
  disabled = false,
  theme,
}: {
  title: string;
  description: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  theme: OnboardingTheme;
}) {
  return (
    <View
      style={[
        styles.choice,
        { backgroundColor: theme.surface, borderColor: theme.border },
        disabled && styles.choiceDisabled,
      ]}
    >
      <View style={styles.choiceText}>
        <Text style={[styles.choiceTitle, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.choiceDescription, { color: theme.secondaryText }]}>
          {description}
        </Text>
      </View>
      <Switch
        accessibilityLabel={title}
        accessibilityHint={description}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        ios_backgroundColor={theme.switchOffTrack}
        trackColor={{
          false: theme.switchOffTrack,
          true: theme.switchOnTrack,
        }}
        thumbColor={theme.switchThumb}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    paddingHorizontal: 20,
    paddingTop: 8,
    alignItems: "flex-end",
  },
  safeArea: { flex: 1 },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  progress: { flexDirection: "row", paddingHorizontal: 24, paddingTop: 12 },
  progressItem: { flex: 1, paddingHorizontal: 3 },
  progressDot: { height: 4, borderRadius: 2 },
  progressDotActive: { backgroundColor: "#3478F5" },
  stepLabel: {
    ...fonts.medium,
    fontSize: 12,
    paddingHorizontal: 27,
    paddingTop: 10,
  },
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingTop: 36,
    paddingBottom: 24,
  },
  title: {
    ...fonts.semiBold,
    fontSize: 27,
    marginTop: 18,
  },
  description: {
    ...fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 28,
    marginTop: 8,
  },
  label: {
    ...fonts.medium,
    fontSize: 14,
    marginBottom: 7,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    ...fonts.regular,
    fontSize: 16,
    marginBottom: 16,
    minHeight: 50,
    paddingHorizontal: 14,
  },
  verifiedRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 7,
    marginBottom: 22,
    marginTop: -4,
  },
  verifiedText: {
    ...fonts.medium,
    fontSize: 13,
  },
  colors: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  color: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedColor: { borderWidth: 3 },
  choice: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 16,
    marginBottom: 14,
    padding: 16,
  },
  choiceDisabled: { opacity: 0.5 },
  answers: { gap: 12 },
  answer: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1.5,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 60,
    paddingHorizontal: 18,
  },
  answerPressed: { opacity: 0.7 },
  choiceText: { flex: 1 },
  choiceTitle: {
    ...fonts.semiBold,
    fontSize: 16,
  },
  choiceDescription: {
    ...fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5,
  },
  infoBox: { borderRadius: 12, padding: 16 },
  infoText: {
    ...fonts.regular,
    fontSize: 14,
    lineHeight: 21,
  },
  permissionButton: {
    alignItems: "center",
    backgroundColor: "#3478F5",
    borderRadius: 12,
    justifyContent: "center",
    minHeight: 52,
  },
  permissionButtonText: {
    color: "#FFFFFF",
    ...fonts.semiBold,
    fontSize: 16,
  },
  footer: {
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  backButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
    paddingHorizontal: 18,
  },
  backText: {
    color: "#475467",
    ...fonts.semiBold,
    fontSize: 15,
  },
  disabledText: { opacity: 0.3 },
  nextButton: {
    alignItems: "center",
    backgroundColor: "#3478F5",
    borderRadius: 12,
    flex: 1,
    justifyContent: "center",
    minHeight: 50,
  },
  nextText: {
    color: "#FFFFFF",
    ...fonts.semiBold,
    fontSize: 16,
  },
  disabledButton: { opacity: 0.55 },
});
