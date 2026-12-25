import { useNavigationContainerRef } from "expo-router";
import { useEffect } from "react";
import { setLeavesApp } from "@/modules/back-preview";
import { reportHandledError } from "@/lib/sentry";

/**
 * Keeps Android told whether back would leave the app: only where there is no
 * screen or tab to go back to. A screen that catches back itself must
 * therefore have one, as the map does — it goes back to Tänään.
 */
export function useBackPreview() {
  const navigation = useNavigationContainerRef();
  useEffect(() => {
    let last: boolean | undefined;
    const update = () => {
      const leaves = navigation.isReady() && !navigation.canGoBack();
      if (leaves === last) return;
      last = leaves;
      setLeavesApp(leaves).catch((error) => {
        reportHandledError(error, { area: "navigation", operation: "back_preview" });
      });
    };
    update();
    return navigation.addListener("state", update);
  }, [navigation]);
}
