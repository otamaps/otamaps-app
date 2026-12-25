import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

/**
 * The tick Android gives when a choice moves to another option: a tab, a day,
 * a step on a slider. Through the system's own feedback, so it is as strong
 * as in other apps and stays quiet when touch feedback is off in Settings.
 *
 * Nothing on iOS, where the system's picker ticks by itself.
 */
export function tickSelection() {
  if (Platform.OS !== "android") return;
  void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click).catch(
    () => undefined,
  );
}
