import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { AppState } from "react-native";

/**
 * Runs `start` while the screen is the one in view and the app is open, and
 * the clean-up it returns as soon as either ends. Coming back starts it
 * again, so `start` also loads what a timer would have.
 *
 * A tab stays mounted once visited, and on Android timers go on in the
 * background for as long as background location is on. The map asked for
 * friends and the queue twice a minute through a whole school day in a
 * pocket.
 */
export function useWhileVisible(start: () => () => void): void {
  useFocusEffect(
    useCallback(() => {
      let stop = AppState.currentState === "background" ? null : start();
      const subscription = AppState.addEventListener("change", (state) => {
        // `inactive`, the control centre pulled down on iOS, leaves it running.
        if (state === "active") {
          stop ??= start();
        } else if (state === "background") {
          stop?.();
          stop = null;
        }
      });
      return () => {
        subscription.remove();
        stop?.();
      };
    }, [start]),
  );
}
