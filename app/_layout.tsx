// Must be the first import so notifee.registerForegroundService() runs before
// any notification with asForegroundService:true is displayed.
import "@/lib/bleBackgroundTask";
import "@/lib/sentry";
import "@/lib/mapbox";

import { LunchNudgePrompt } from "@/components/canteen/LunchNudgePrompt";
import { BackgroundLocationPrompt } from "@/components/friends/BackgroundLocationPrompt";
import RequiredUpdateGate from "@/components/updates/RequiredUpdateGate";
import { UserProvider } from "@/context/UserContext";
import {
  isBLEBackgroundEnabled,
  setBLEBackgroundEnabled,
  startBLEBackgroundService,
  stopBLEBackgroundService,
  stopBLETrackingForSignOut,
} from "@/lib/bleBackgroundManager";
import {
  startForegroundTracking,
  stopForegroundTracking,
} from "@/lib/bleTrackingRuntime";
import { clearLessonLiveActivity } from "@/lib/lessonLiveActivity";
import { cancelLunchNudges } from "@/lib/lunchNudge";
import { supabase } from "@/lib/supabase";
import { useBackPreview } from "@/lib/useBackPreview";
import { getTrackingConsentChoices } from "@/lib/userPreferences";
import { clearWidgetData } from "@/lib/widgetData";
import { turnOffMessageNotifications } from "@/lib/wilma/messageNotifications";
import { liteClient as algoliasearch } from "algoliasearch/lite";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { InstantSearch } from "react-instantsearch-core";
import { AppState, useColorScheme, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";
import { SumUpProvider } from "sumup-react-native-alpha";
import * as Sentry from "@sentry/react-native";

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

const searchClient = algoliasearch(
  "MNY63FWK0H",
  "ffb5602ea099a9093f94ecd815ebb42f"
);

// Load the Figtree font
function useLoadedAssets() {
  const [fontsLoaded] = useFonts({
    "Figtree-Regular": require("../assets/fonts/Figtree-Regular.ttf"),
    "Figtree-Medium": require("../assets/fonts/Figtree-Medium.ttf"),
    "Figtree-SemiBold": require("../assets/fonts/Figtree-SemiBold.ttf"),
    "Figtree-Bold": require("../assets/fonts/Figtree-Bold.ttf"),
  });

  return fontsLoaded;
}

function RootLayoutNav() {
  const fontsLoaded = useLoadedAssets();
  useBackPreview();
  const isDark = useColorScheme() === "dark";

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <SumUpProvider publicKey={process.env.EXPO_PUBLIC_SUMUP_API_KEY || ""}>
        <UserProvider>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <Stack
              screenOptions={{
                headerShown: false, // this disables the default header everywhere
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="(app)/me" options={{ headerShown: false }} />
              <Stack.Screen name="welcome" options={{ headerShown: false }} />
              <Stack.Screen name="+not-found" />
            </Stack>
            <BackgroundLocationPrompt />
            <LunchNudgePrompt />
          </GestureHandlerRootView>
        </UserProvider>
      </SumUpProvider>
    </ThemeProvider>
  );
}

export default Sentry.wrap(function RootLayout() {
  const isDark = useColorScheme() === "dark";

  useEffect(() => {
    let disposed = false;

    const syncAuthenticatedTracking = async () => {
      const [backgroundEnabled, consent] = await Promise.all([
        isBLEBackgroundEnabled(),
        getTrackingConsentChoices(),
      ]);
      if (disposed) return;
      const trackingPurposeEnabled =
        consent.friend_location_enabled || consent.anonymous_analytics_enabled;
      if (!trackingPurposeEnabled) {
        if (backgroundEnabled) await stopBLEBackgroundService();
        else await stopForegroundTracking();
        return;
      }
      // The phone and the account each keep an answer about background
      // tracking, and it needs a yes from both. A no on the account alone —
      // from another phone, or a save that failed halfway — has to stop the
      // scan by name: `startForegroundTracking` leaves a background one
      // running, so it went on reporting with the switch showing off.
      if (backgroundEnabled && !consent.background_tracking_enabled) {
        await setBLEBackgroundEnabled(false);
        return;
      }
      if (AppState.currentState === "active") {
        if (backgroundEnabled) {
          await startBLEBackgroundService();
        } else {
          await startForegroundTracking();
        }
      } else if (!backgroundEnabled) {
        await stopForegroundTracking();
      }
    };

    const syncTracking = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (disposed) return;
      if (!session) {
        await stopForegroundTracking();
        return;
      }
      try {
        await syncAuthenticatedTracking();
      } catch (error) {
        console.warn("Unable to load tracking consent; tracking stays off", error);
        await stopForegroundTracking();
      }
    };

    void syncTracking();

    const appStateSubscription = AppState.addEventListener("change", () => {
      void syncTracking();
    });

    // Start / stop as the user signs in or out
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") {
        void syncAuthenticatedTracking().catch(async (error) => {
          console.warn("Unable to load tracking consent; tracking stays off", error);
          await stopForegroundTracking();
        });
      } else if (event === "SIGNED_OUT") {
        void stopBLETrackingForSignOut();
        void clearWidgetData();
        void turnOffMessageNotifications();
        void cancelLunchNudges().catch(() => undefined);
        void clearLessonLiveActivity().catch(() => undefined);
      }
    });

    return () => {
      disposed = true;
      appStateSubscription.remove();
      subscription.unsubscribe();
    };
  }, []);

  return (
    <View
      style={{ flex: 1, backgroundColor: isDark ? "#18191B" : "transparent" }}
    >
      <InstantSearch searchClient={searchClient} indexName="rooms_rows">
        <RootLayoutNav />
      </InstantSearch>
      <RequiredUpdateGate />
      <StatusBar style={isDark ? "light" : "dark"} />
    </View>
  );
});
