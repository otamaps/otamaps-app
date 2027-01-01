import {
  isBLEBackgroundEnabled,
  setBLEBackgroundEnabled,
  stopBLEBackgroundService,
} from "@/lib/bleBackgroundManager";
import { requestBleTrackingPermissions } from "@/lib/blePermissions";
import { turnOffBackgroundLocation, turnOnBackgroundLocation } from "@/lib/friendSharing";
import {
  ensureCardNotifications,
  isLessonLiveActivityEnabled,
  offerExactAlarms,
  setLessonLiveActivityEnabled,
} from "@/lib/lessonLiveActivity";
import { requestAccountDeletion } from "@/lib/accountDeletionRequest";
import { openExternalUrl } from "@/lib/openExternalUrl";
import { isLiveActivityAvailable } from "@/modules/lesson-live-activity";
import { startForegroundTracking, stopAllTracking } from "@/lib/bleTrackingRuntime";
import { supabase } from "@/lib/supabase";
import { shareWeeksAheadSoon } from "@/lib/scheduleAhead";
import {
  clearSharedWeeklySchedules,
  syncSharedWeeklySchedule,
} from "@/lib/sharedSchedule";
import {
  getScheduleAhead,
  getUserPreferences,
  type ScheduleAhead,
  setScheduleAhead,
  updateConsentChoices,
} from "@/lib/userPreferences";
import { fetchSchedule } from "@/lib/wilma/graphqlClient";
import {
  getMessageNotificationState,
  type MessageNotificationState,
  turnOffMessageNotifications,
  turnOnMessageNotifications,
} from "@/lib/wilma/messageNotifications";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import { radii } from "@/constants/theme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import {
  Pressable,
  AppText,
  Row,
  SettingSwitch,
  StateView,
  Surface,
  useNativeHeader,
  useTheme,
} from "@/components/ui";
import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Platform, ScrollView, StyleSheet, View } from "react-native";

type Banner = { message: string; actionLabel?: string; onAction?: () => void };

export default function Settings() {
  const [loading, setLoading] = useState(true);
  const [notificationPermission, setNotificationPermission] = useState(false);
  const [messageNotifications, setMessageNotifications] =
    useState<MessageNotificationState>("unsupported");
  const [isDebugMode, setIsDebugMode] = useState(false);
  const [liveActivity, setLiveActivity] = useState(false);
  // iOS 16.2+ only, and the user can revoke Live Activities for the app in
  // iOS Settings at any time — so the row is hidden rather than shown broken.
  const [liveActivitySupported] = useState(() => isLiveActivityAvailable());
  const [friendLocation, setFriendLocation] = useState(false);
  const [shareSchedule, setShareSchedule] = useState(false);
  const [ahead, setAhead] = useState<ScheduleAhead>("unsupported");
  const [anonymousAnalytics, setAnonymousAnalytics] = useState(false);
  const [backgroundTracking, setBackgroundTracking] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [requestingDeletion, setRequestingDeletion] = useState(false);

  const showError = (
    message: string,
    action?: { label: string; onPress: () => void },
  ) => setBanner({ message, actionLabel: action?.label, onAction: action?.onPress });

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 6000);
    return () => clearTimeout(timer);
  }, [banner]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [
          preferences,
          backgroundEnabled,
          notification,
          debugMode,
          liveActivityEnabled,
          scheduleAhead,
        ] = await Promise.all([
          getUserPreferences({ forceRefresh: true }),
          isBLEBackgroundEnabled(),
          Notifications.getPermissionsAsync(),
          AsyncStorage.getItem("isDebugMode"),
          isLessonLiveActivityEnabled(),
          // Its row is left out rather than failing the whole screen.
          getScheduleAhead().catch((): ScheduleAhead => "unsupported"),
        ]);
        if (cancelled) return;
        setFriendLocation(preferences.friend_location_enabled);
        setShareSchedule(preferences.schedule_sharing_enabled);
        setAhead(scheduleAhead);
        setAnonymousAnalytics(preferences.anonymous_analytics_enabled);
        setBackgroundTracking(
          preferences.background_tracking_enabled && backgroundEnabled
        );
        setNotificationPermission(notification.status === "granted");
        setIsDebugMode(debugMode === "true");
        setLiveActivity(liveActivityEnabled);
      } catch (error) {
        Alert.alert(
          "Asetuksia ei voitu ladata",
          error instanceof Error ? error.message : "Yritä uudelleen."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    // Not part of the load above: its row appears when the Wilma server has
    // answered, and the other settings do not wait for that.
    getMessageNotificationState()
      .then((state) => {
        if (!cancelled) setMessageNotifications(state);
      })
      .catch((error) => console.warn("Wilma notification state failed", error));
    return () => {
      cancelled = true;
    };
  }, []);

  const ensureForegroundTracking = async () => {
    const permission = await requestBleTrackingPermissions(false);
    if (!permission.success) return false;
    return (await startForegroundTracking()).success;
  };

  // Every consent toggle below is optimistic: the switch flips the instant
  // the user taps it, the Supabase write happens in the background, and only
  // a failure touches the switch again — snapping it back to the value the
  // server actually has and surfacing a banner instead of blocking on it.
  const changeFriendLocation = (enabled: boolean) => {
    const previous = friendLocation;
    setFriendLocation(enabled);
    void (async () => {
      try {
        await updateConsentChoices({ friend_location_enabled: enabled });
        if (!enabled) {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (session) {
            await supabase.from("locations").delete().eq("user_id", session.user.id);
          }
        }
        if (enabled) await ensureForegroundTracking();
        if (!enabled && !anonymousAnalytics) await disableAllTracking();
      } catch (error) {
        setFriendLocation(previous);
        showError(`Asetusta ei voitu tallentaa. ${errorMessage(error)}`);
      }
    })();
  };

  const changeAnonymousAnalytics = (enabled: boolean) => {
    const previous = anonymousAnalytics;
    setAnonymousAnalytics(enabled);
    void (async () => {
      try {
        await updateConsentChoices({ anonymous_analytics_enabled: enabled });
        if (enabled) await ensureForegroundTracking();
        if (!enabled && !friendLocation) await disableAllTracking();
      } catch (error) {
        setAnonymousAnalytics(previous);
        showError(`Asetusta ei voitu tallentaa. ${errorMessage(error)}`);
      }
    })();
  };

  const changeScheduleSharing = (enabled: boolean) => {
    const previous = shareSchedule;
    setShareSchedule(enabled);
    void (async () => {
      try {
        await updateConsentChoices({ schedule_sharing_enabled: enabled });
        // Turning sharing off clears the answer about the coming weeks.
        setAhead(await getScheduleAhead().catch((): ScheduleAhead => "unsupported"));
        if (!enabled) {
          await clearSharedWeeklySchedules();
        } else {
          try {
            const schedule = await fetchSchedule(undefined, { forceRefresh: true });
            await syncSharedWeeklySchedule(schedule.schedule);
          } catch (syncError) {
            // The consent itself saved fine — only this week's schedule sync
            // failed, so the switch stays on rather than being reverted.
            showError(
              "Jakaminen on päällä, mutta tämän viikon lukujärjestystä ei saatu vielä ladattua. Avaa Tänään-välilehti ja yritä uudelleen."
            );
            console.warn("Shared schedule initial sync failed", syncError);
          }
        }
      } catch (error) {
        setShareSchedule(previous);
        showError(`Asetusta ei voitu tallentaa. ${errorMessage(error)}`);
      }
    })();
  };

  const changeScheduleAhead = (enabled: boolean) => {
    const previous = ahead;
    setAhead(enabled ? "yes" : "no");
    void (async () => {
      try {
        await setScheduleAhead(enabled);
        if (enabled) shareWeeksAheadSoon();
      } catch (error) {
        setAhead(previous);
        showError(`Asetusta ei voitu tallentaa. ${errorMessage(error)}`);
      }
    })();
  };

  // The save that turned off the last purpose turned off the consent to
  // background tracking with it, so only the phone is left to stop.
  const disableAllTracking = async () => {
    setBackgroundTracking(false);
    await stopBLEBackgroundService();
    await stopAllTracking(true);
  };

  const changeBackgroundTracking = (enabled: boolean) => {
    if (!friendLocation && !anonymousAnalytics) return;
    setBackgroundTracking(enabled);
    void (async () => {
      try {
        if (!enabled) {
          await turnOffBackgroundLocation();
          return;
        }
        await turnOnBackgroundLocation();
      } catch (error) {
        // Off, whichever step failed.
        setBackgroundTracking(false);
        if (!enabled) {
          await setBLEBackgroundEnabled(false).catch(() => undefined);
          await updateConsentChoices({ background_tracking_enabled: false }).catch(
            () => undefined
          );
          showError(`Asetusta ei voitu tallentaa. ${errorMessage(error)}`);
          return;
        }
        showError(
          `Taustapaikannusta ei voitu ottaa käyttöön. ${errorMessage(error)}`,
          { label: "Avaa asetukset", onPress: () => Linking.openSettings() }
        );
      }
    })();
  };

  const askForDeletion = async () => {
    setRequestingDeletion(true);
    try {
      await requestAccountDeletion();
      Alert.alert("Pyyntö lähetetty", "Poistamme tilisi 30 päivän kuluessa.");
    } catch (error) {
      Alert.alert("Pyynnön lähetys ei onnistunut", errorMessage(error));
    } finally {
      setRequestingDeletion(false);
    }
  };

  const confirmDeletionRequest = () =>
    Alert.alert(
      "Pyydetäänkö tilin poistoa?",
      "Poistamme OtaMaps-tilisi, kaverisi ja jakamasi tiedot 30 päivän kuluessa. Wilma-tunnuksesi toimii edelleen.",
      [
        { text: "Peruuta", style: "cancel" },
        { text: "Lähetä pyyntö", style: "destructive", onPress: () => void askForDeletion() },
      ]
    );

  const changeNotifications = async (enabled: boolean) => {
    if (!enabled) {
      await Linking.openSettings();
      return;
    }
    const result = await Notifications.requestPermissionsAsync();
    setNotificationPermission(result.status === "granted");
  };

  const turnOnMessages = async () => {
    const previous = messageNotifications;
    setMessageNotifications("on");
    try {
      await turnOnMessageNotifications();
      setNotificationPermission(true);
    } catch (error) {
      setMessageNotifications(previous);
      showError(errorMessage(error));
    }
  };

  // The server keeps the password for this, which nothing else in the app
  // does, so it is said and agreed to before anything is sent.
  const changeMessageNotifications = (enabled: boolean) => {
    if (!enabled) {
      setMessageNotifications("off");
      void turnOffMessageNotifications();
      return;
    }
    Alert.alert(
      "Tallennetaanko Wilma-salasanasi?",
      "OtaMapsin palvelin tarkistaa viestisi puolestasi noin 10 minuutin välein klo 7–22. Sitä varten se tallentaa Wilma-tunnuksesi ja salasanasi salattuina. Ne poistetaan, kun otat ilmoitukset pois käytöstä tai kirjaudut ulos.",
      [
        { text: "Peruuta", style: "cancel" },
        { text: "Tallenna ja ota käyttöön", onPress: () => void turnOnMessages() },
      ],
    );
  };

  const changeLiveActivity = async (enabled: boolean) => {
    if (enabled && !(await ensureCardNotifications())) {
      setLiveActivity(false);
      return;
    }
    setLiveActivity(enabled);
    // Turning it on cannot start the card from here — ActivityKit only starts
    // an activity from the foreground with the day's lessons in hand, which
    // the Wilma tab does on its next load.
    await setLessonLiveActivityEnabled(enabled);
    if (enabled) void offerExactAlarms();
  };

  const changeDebugMode = async (enabled: boolean) => {
    setIsDebugMode(enabled);
    await AsyncStorage.setItem("isDebugMode", enabled.toString());
  };

  const header = useNativeHeader({ title: "Asetukset", background: "page" });

  // The scroll view is the screen's root and stays mounted through loading,
  // so the large title has something to attach to from the first frame.
  return (
    <>
      <Stack.Screen options={header} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {loading ? (
          <StateView loading />
        ) : (
          <>
            {banner ? (
              <ErrorBanner
                message={banner.message}
                actionLabel={banner.actionLabel}
                onAction={banner.onAction}
                onDismiss={() => setBanner(null)}
              />
            ) : null}

            <Surface title="Tietosuoja">
              <SettingSwitch
                title="Sijainti kavereille"
                description="Näytä sijaintisi vain hyväksytyille kavereillesi."
                value={friendLocation}
                onValueChange={changeFriendLocation}
              />
              <SettingSwitch
                title="Viikkolukujärjestys kavereille"
                description="Jaa tämän viikon oppitunnit vain hyväksytyille kavereillesi."
                value={shareSchedule}
                onValueChange={changeScheduleSharing}
              />
              {shareSchedule && ahead !== "unsupported" && ahead !== "off" ? (
                <SettingSwitch
                  title="Myös tulevat viikot"
                  description="Jaa lisäksi kolmen seuraavan viikon oppitunnit samoille kavereille."
                  value={ahead === "yes"}
                  onValueChange={changeScheduleAhead}
                />
              ) : null}
              <SettingSwitch
                title="Anonyymit ruuhka-arviot"
                description="Lähetä karkea tila- ja aikatieto ilman käyttäjätunnusta, luokkaa tai tarkkoja koordinaatteja."
                value={anonymousAnalytics}
                onValueChange={changeAnonymousAnalytics}
              />
              {Platform.OS === "android" || Platform.OS === "ios" ? (
                <SettingSwitch
                  title="Taustapaikannus"
                  description="Tunnista koulun majakoita myös silloin, kun OtaMaps ei ole näkyvissä."
                  value={backgroundTracking}
                  disabled={!friendLocation && !anonymousAnalytics}
                  onValueChange={changeBackgroundTracking}
                />
              ) : null}
            </Surface>

            <Surface title="Sovellus">
              <SettingSwitch
                title="Ilmoitukset"
                description="Lupa näyttää ilmoituksia tässä puhelimessa."
                value={notificationPermission}
                onValueChange={(value) => void changeNotifications(value)}
              />
              {messageNotifications !== "unsupported" ? (
                <SettingSwitch
                  title="Uudet Wilma-viestit"
                  description={
                    messageNotifications === "refused"
                      ? "Wilma ei hyväksynyt salasanaasi. Kirjaudu Wilmaan uudelleen, niin ilmoitukset jatkuvat."
                      : "Saat ilmoituksen uudesta viestistä. Palvelin tallentaa Wilma-salasanasi salattuna."
                  }
                  value={messageNotifications === "on"}
                  onValueChange={changeMessageNotifications}
                />
              ) : null}
              {liveActivitySupported ? (
                <SettingSwitch
                  title="Tunti lukitusnäytöllä"
                  description={
                    Platform.OS === "android"
                      ? "Näytä meneillään oleva tunti, sen päättymisaika ja seuraava tunti tai lounas ilmoituksena ja lukitusnäytöllä."
                      : "Näytä meneillään oleva tunti, sen päättymisaika ja seuraava tunti tai lounas. Päivittyy, kun avaat sovelluksen."
                  }
                  value={liveActivity}
                  onValueChange={(value) => void changeLiveActivity(value)}
                />
              ) : null}
              <Row onPress={() => router.push("/me/lunch")}>
                <View style={styles.rowText}>
                  <AppText variant="rowTitle">Kouluruoka</AppText>
                  <AppText variant="meta" color="textMuted" style={styles.rowDescription}>
                    Viikon ruokalista ja sen ilmoitukset.
                  </AppText>
                </View>
              </Row>
              <Row onPress={() => router.push("/me/map")}>
                <View style={styles.rowText}>
                  <AppText variant="rowTitle">Kartta</AppText>
                  <AppText variant="meta" color="textMuted" style={styles.rowDescription}>
                    Animaatiot ja kevyempi kartta.
                  </AppText>
                </View>
              </Row>
              <SettingSwitch
                title="Debug-tila"
                description="Näytä kehittäjätoiminnot."
                value={isDebugMode}
                onValueChange={(value) => void changeDebugMode(value)}
              />
            </Surface>

            <Surface>
              <Row onPress={() => router.push("/welcome/(post)/permissions")}>
                <AppText variant="body" style={styles.rowLabel}>
                  Käy onboarding uudelleen
                </AppText>
              </Row>
              <Row
                onPress={() => void openExternalUrl("https://otamaps.fi/privacy")}
              >
                <AppText variant="body" style={styles.rowLabel}>
                  Tietosuoja
                </AppText>
              </Row>
              <Row
                onPress={() => void openExternalUrl("https://otamaps.fi/terms")}
              >
                <AppText variant="body" style={styles.rowLabel}>
                  Käyttöehdot
                </AppText>
              </Row>
            </Surface>

            <Surface>
              <Row
                onPress={requestingDeletion ? undefined : confirmDeletionRequest}
                chevron={false}
              >
                <AppText variant="body" color="danger">
                  {requestingDeletion ? "Lähetetään pyyntöä…" : "Poista tili"}
                </AppText>
              </Row>
            </Surface>
          </>
        )}
      </ScrollView>
    </>
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Yritä hetken kuluttua uudelleen.";
}

function ErrorBanner({
  message,
  actionLabel,
  onAction,
  onDismiss,
}: {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.errorBanner,
        { backgroundColor: theme.dangerTint, borderColor: theme.dangerBorder },
      ]}
    >
      <PlatformSymbol
        ios="exclamationmark.triangle.fill"
        android="error"
        size={18}
        tintColor={theme.danger}
        style={styles.errorIcon}
      />
      <View style={styles.errorTextContainer}>
        <AppText variant="meta" color="danger">
          {message}
        </AppText>
        {actionLabel && onAction ? (
          <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
            <AppText variant="rowTitle" color="danger" style={styles.errorAction}>
              {actionLabel}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      <Pressable
        onPress={onDismiss}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Piilota ilmoitus"
      >
        <PlatformSymbol ios="xmark" android="close" size={16} tintColor={theme.danger} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 40 },
  rowText: { flex: 1 },
  rowLabel: { flex: 1 },
  rowDescription: { marginTop: 4 },
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: 12,
    marginHorizontal: 16,
    marginTop: 16,
  },
  errorIcon: { marginTop: 2 },
  errorTextContainer: { flex: 1, gap: 6 },
  errorAction: { marginTop: 2 },
});
