import { PlaceDisc } from "@/components/map/MapSheetCards";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import { PromptCard } from "@/components/PromptCard";
import { AppText, Button, Pressable, useTheme } from "@/components/ui";
import { radii, sheet } from "@/constants/theme";
import {
  setBackgroundLocationAnswered,
  setBackgroundLocationAsked,
  shouldAskForBackgroundLocationOnOpen,
  turnOffBackgroundLocation,
  turnOnBackgroundLocation,
} from "@/lib/friendSharing";
import { reportHandledError } from "@/lib/sentry";
import { useSegments } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  AppState,
  Keyboard,
  Linking,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Lets the first screen draw itself before anything is put over it. */
const OPENING_MS = 1500;
/** How long the banner stays: long enough to read it and to change one's mind. */
const BANNER_MS = 9000;

const BANNER_TEXT = "Sijaintisi päivittyy nyt myös taustalla";

// Set by the one prompt in the root layout, so that a list row or a pushed
// screen can ask without either of them holding the question itself.
let openQuestion: (() => void) | null = null;

/** Asks whether to go on finding one's place with the app out of sight. */
export function askForBackgroundLocation() {
  openQuestion?.();
}

/**
 * The question about background location, and the banner that says it is on.
 * Asked by itself once, when the app opens, of someone whose friends can see
 * them; after that only from the row on the map and in the friends list.
 *
 * Nothing is turned on without a yes. Who may see a student's place, and when,
 * is the student's to decide, and the account keeps a record of each answer.
 */
export function BackgroundLocationPrompt() {
  const theme = useTheme();
  const inTabs = useSegments()[0] === "(tabs)";
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [banner, setBanner] = useState(false);

  const open = useCallback(() => {
    Keyboard.dismiss();
    setProblem(null);
    setBanner(false);
    setAsking(true);
  }, []);

  // One function for good: a new one would start the banner's clock again.
  const closeBanner = useCallback(() => setBanner(false), []);

  useEffect(() => {
    openQuestion = open;
    return () => {
      openQuestion = null;
    };
  }, [open]);

  useEffect(() => {
    if (!inTabs) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        shouldAskForBackgroundLocationOnOpen()
          .then((ask) => {
            if (ask && active && AppState.currentState === "active") open();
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
  }, [inTabs, open]);

  const close = () => {
    setAsking(false);
    void setBackgroundLocationAsked().catch(() => undefined);
  };

  const accept = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await turnOnBackgroundLocation();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Yritä uudelleen.");
      return;
    } finally {
      setBusy(false);
    }
    void setBackgroundLocationAnswered().catch(() => undefined);
    close();
    setBanner(true);
  };

  const decline = () => {
    // After a yes that could not be carried out this only closes the
    // question: the row stays, for when Bluetooth or the connection is back.
    if (!problem) void setBackgroundLocationAnswered().catch(() => undefined);
    close();
  };

  if (asking) {
    return (
      // The hardware back button leaves the question open for the row.
      <PromptCard onBack={busy ? undefined : close}>
        <ScrollView bounces={false} style={styles.copy} contentContainerStyle={styles.copyContent}>
          <PlaceDisc
            glyph={{ ios: "location.fill", android: "my_location" }}
            fill={theme.accent}
            tint={theme.map.pinRing}
            size={52}
          />
          <AppText variant="title" style={styles.centred} accessibilityRole="header">
            Päivitetäänkö sijaintisi myös taustalla?
          </AppText>
          <AppText color="textSecondary" style={styles.centred}>
            Kaverit näkevät sijaintisi, vaikka puhelin on taskussa eikä OtaMaps ole auki.
          </AppText>
          {problem ? (
            <View style={styles.problem} accessibilityLiveRegion="polite">
              <AppText variant="bodySmall" color="danger" style={styles.centred}>
                Taustapaikannusta ei voitu ottaa käyttöön. {problem}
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
          <Button title="Ota käyttöön" onPress={() => void accept()} loading={busy} />
          <Pressable
            onPress={decline}
            rippleRadius={radii.pill}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            style={({ pressed }) => [styles.decline, (pressed || busy) && styles.pressed]}
          >
            <AppText variant="bodySmall" color="textSecondary">
              Ei nyt
            </AppText>
          </Pressable>
        </View>
      </PromptCard>
    );
  }

  return banner ? <OnBanner onClose={closeBanner} /> : null;
}

/** Says that background location went on, with the way back beside it. */
function OnBanner({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    AccessibilityInfo.announceForAccessibility(BANNER_TEXT);
    // Read aloud, nine seconds are not enough to find the button in.
    AccessibilityInfo.isScreenReaderEnabled()
      .catch(() => false)
      .then((reading) => {
        if (!gone && !reading) timer = setTimeout(onClose, BANNER_MS);
      });
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [onClose]);

  const turnOff = () => {
    onClose();
    turnOffBackgroundLocation().catch((error) => {
      reportHandledError(error, { area: "friends", operation: "turn_off_background_location" });
      // The phone itself stops first, so what failed is saving it.
      Alert.alert("Valintaa ei voitu tallentaa", "Tarkista yhteys ja kytke taustapaikannus pois asetuksista.");
    });
  };

  return (
    <View style={[styles.bannerArea, { top: insets.top + 8 }]} pointerEvents="box-none">
      <Animated.View
        entering={FadeInUp.duration(260)}
        exiting={FadeOutUp.duration(200)}
        style={[styles.banner, { backgroundColor: theme.card, borderColor: theme.border }]}
      >
        <PlaceDisc
          glyph={{ ios: "location.fill", android: "my_location" }}
          fill={theme.accent}
          tint={theme.map.pinRing}
          size={36}
        />
        <View style={styles.bannerText}>
          <AppText variant="rowTitle">{BANNER_TEXT}</AppText>
          <Pressable
            onPress={turnOff}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Kytke taustapaikannus pois"
            style={({ pressed }) => pressed && styles.pressed}
          >
            <AppText variant="rowTitle" color="accent">
              Kytke pois
            </AppText>
          </Pressable>
        </View>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Piilota ilmoitus">
          <PlatformSymbol ios="xmark" android="close" size={16} tintColor={theme.textMuted} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  copy: { flexGrow: 0, flexShrink: 1 },
  copyContent: { alignItems: "center", gap: 10 },
  centred: { textAlign: "center" },
  problem: { alignItems: "center", gap: 6, marginTop: 4 },
  buttons: { gap: 4, marginTop: 20 },
  // Small to look at, and still a full finger's height to press.
  decline: { alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 24 },
  bannerArea: { position: "absolute", left: 12, right: 12, alignItems: "center" },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    width: "100%",
    maxWidth: 460,
    padding: 14,
    borderRadius: sheet.radius,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 10,
  },
  bannerText: { flex: 1, gap: 4, alignItems: "flex-start" },
  pressed: { opacity: 0.6 },
});
