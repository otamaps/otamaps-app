import { isTransientNetworkError } from "@/lib/networkErrors";
import { getSessionOrSaved } from "@/lib/savedSession";
import { supabase } from "@/lib/supabase";
import { isOnboardingComplete } from "@/lib/userPreferences";
import { Buffer } from "buffer";
import { Stack, useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, useColorScheme, View } from "react-native";

const runtimeGlobal = globalThis as typeof globalThis & {
  Buffer?: typeof Buffer;
};

if (typeof runtimeGlobal.Buffer === "undefined") {
  runtimeGlobal.Buffer = Buffer;
}

type Destination = "/welcome" | "/home" | "/welcome/(post)/permissions";

async function launchDestination(): Promise<Destination> {
  const { session, offline } = await getSessionOrSaved();
  if (!session) return "/welcome";
  try {
    // Onboarding ends by saving to the server, so with no server it is a form
    // that cannot be finished. Every kind of sharing stays off until it is
    // done, and the next launch asks again.
    return (await isOnboardingComplete()) || offline
      ? "/home"
      : "/welcome/(post)/permissions";
  } catch (error) {
    console.warn("Unable to load onboarding state", error);
    return offline || isTransientNetworkError(error)
      ? "/home"
      : "/welcome/(post)/permissions";
  }
}

export default function Index() {
  const router = useRouter();
  const isDark = useColorScheme() === "dark";

  useEffect(() => {
    let cancelled = false;
    const go = () => {
      void launchDestination()
        .catch((error): Destination => {
          console.error("Error checking session:", error);
          return "/welcome";
        })
        .then((destination) => {
          if (!cancelled) router.replace(destination);
        });
    };
    go();

    // Only a real sign-in or sign-out counts. The event Supabase sends on
    // subscribing carries no session when the token could not be renewed,
    // which read here as signed out.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        // Out of the callback first: Supabase holds its lock during it, and
        // asking for the session from inside would wait on itself.
        setTimeout(() => {
          if (!cancelled) go();
        }, 0);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [router]);

  // Show loading indicator while checking auth state
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: isDark ? "#18191B" : "transparent",
      }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <ActivityIndicator size="large" color={isDark ? "#fff" : "#3478F5"} />
    </View>
  );
}
