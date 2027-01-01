import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { noteLunchNudgeTapped } from "../lunchNudge";
import { syncMessageNotifications } from "./messageNotifications";
import { notificationTarget } from "./notificationTarget";

// Without this, a notification that arrives while the app is open is not shown.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * Opens what a tapped notification is about. Used by the tabs and not by the
 * root: a tap that starts the app arrives before `app/index.tsx` has moved on
 * to the tabs, which would replace the page opened here.
 */
export function useNotificationTaps() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const target = notificationTarget(response.notification.request.content.data);
    if (!target) return;
    // Or the same tap would open the page again when the tabs are mounted anew.
    Notifications.clearLastNotificationResponse();
    if (target.pathname === "/me/lunch") void noteLunchNudgeTapped().catch(() => undefined);
    if (target.pathname === "/home") router.navigate(target.pathname);
    else router.push(target);
  }, [response, router]);

  useEffect(() => {
    void syncMessageNotifications();
  }, []);
}
