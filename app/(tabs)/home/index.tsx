import { WilmaHome } from "@/components/home/WilmaHome";
import LoginView from "@/components/home/LoginView";
import {
  getSession,
  reauthenticate,
} from "@/lib/wilma/graphqlClient";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Screen, StateView } from "@/components/ui";
import { Stack, useFocusEffect } from "expo-router";


type SessionState = "checking" | "loggedOut" | "loggedIn";

const STARTUP_TIMEOUT_MS = 8_000;

export default function HomeScreen() {
  const [sessionState, setSessionState] = useState<SessionState>("checking");

  useEffect(() => {
    async function init() {
      // If we already have a live token, go straight to the dashboard.
      // The dashboard will handle expired tokens itself via gqlFetch re-auth.
      const token = await getSession();
      if (token) {
        setSessionState("loggedIn");
        return;
      }

      // No active token – try a silent re-auth with a hard deadline so we
      // never block the login form for more than STARTUP_TIMEOUT_MS.
      const timeout = new Promise<false>((resolve) =>
        setTimeout(() => resolve(false), STARTUP_TIMEOUT_MS),
      );
      const ok = await Promise.race([reauthenticate(), timeout]);
      setSessionState(ok ? "loggedIn" : "loggedOut");
    }
    init();
  }, []);

  // A Wilma page whose session has expired leaves the token cleared and
  // sends the student back here (see `wilmaPageErrorText`), but this screen
  // stayed mounted under it as logged in, and the timetable only reloads once
  // a day. Checked again on focus, so the login form shows instead.
  const sessionStateRef = useRef(sessionState);
  useEffect(() => {
    sessionStateRef.current = sessionState;
  }, [sessionState]);
  useFocusEffect(
    useCallback(() => {
      if (sessionStateRef.current !== "loggedIn") return;
      void getSession()
        .then((token) => {
          if (!token) setSessionState((current) => (current === "loggedIn" ? "loggedOut" : current));
        })
        .catch(() => {});
    }, []),
  );

  if (sessionState === "checking") {
    return (
      <Screen background="page">
        <Stack.Screen options={{ headerShown: false }} />
        <StateView loading />
      </Screen>
    );
  }

  if (sessionState === "loggedOut") {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <LoginView onLogin={() => setSessionState("loggedIn")} />
      </>
    );
  }

  return (
    <WilmaHome onLogout={() => setSessionState("loggedOut")} />
  );
}
