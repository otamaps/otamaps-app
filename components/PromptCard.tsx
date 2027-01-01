import { useTheme } from "@/components/ui";
import { sheet } from "@/constants/theme";
import type { ReactNode } from "react";
import { Modal, Platform, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * A question the app asks by itself: a card at the foot of a dimmed screen.
 * Goes in the root layout, over everything. `onBack` is Android's back button.
 */
export function PromptCard({ onBack, children }: { onBack?: () => void; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Cover onBack={onBack}>
      <Animated.View
        entering={FadeIn.duration(200)}
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }]}
      />
      <Animated.View
        entering={FadeInDown.duration(260)}
        style={[
          styles.card,
          {
            backgroundColor: theme.card,
            marginTop: insets.top + 12,
            marginBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        {children}
      </Animated.View>
    </Cover>
  );
}

/**
 * What the question lies on: the whole screen. On iOS a plain view and not a
 * `Modal`, because iOS presents one at a time and drops the next without a
 * word, and that next one could be `RequiredUpdateGate`. Android stacks them,
 * and there a `Modal` brings the back button and the screen reader along.
 */
function Cover({ onBack, children }: { onBack?: () => void; children: ReactNode }) {
  if (Platform.OS === "android") {
    return (
      <Modal
        visible
        transparent
        animationType="none"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={onBack ?? (() => undefined)}
      >
        <View style={styles.cover}>{children}</View>
      </Modal>
    );
  }
  return (
    <Animated.View
      exiting={FadeOut.duration(180)}
      style={[StyleSheet.absoluteFill, styles.cover]}
      accessibilityViewIsModal
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: { flex: 1, justifyContent: "flex-end", paddingHorizontal: 12 },
  card: {
    flexShrink: 1,
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    borderRadius: sheet.radius,
    borderCurve: "continuous",
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 10,
  },
});
