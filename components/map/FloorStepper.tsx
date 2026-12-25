import { PlatformSymbol } from "@/components/PlatformSymbol";
import { Pressable, useTheme } from "@/components/ui";
import { tickSelection } from "@/lib/haptics";
import { fonts } from "@/constants/typography";
import * as Haptics from "expo-haptics";
import { useEffect, type ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { GlassSurface } from "./GlassSurface";

type Props = {
  value: number;
  onChange: (floor: number) => void;
  min: number;
  max: number;
  /** Friends to be found on a higher or a lower floor: a dot on that arrow. */
  friendsAbove?: boolean;
  friendsBelow?: boolean;
  /** Hides it the glass-safe way; see `GlassSurface`. */
  visible?: boolean;
};

const WIDTH = 48;
/** Height of the number window, and of each number in the strip. */
const ROW = 40;
/**
 * How far a finger moves, vertically, before a touch on the capsule counts
 * as a swipe rather than a tap — and the swipe has then moved one floor.
 */
const SWIPE_DISTANCE = 16;
/** Near-critically damped and stiff: lands fast, with no visible bounce. */
const SNAP = { stiffness: 700, damping: 46, mass: 0.6 };
// Plain JS functions for the gesture to call back to. Handing the worklet the
// `Haptics` module itself would have it copy the whole module to the UI thread.
const hapticTick = () => void Haptics.selectionAsync();

/**
 * Which floor the map shows, on a floating glass capsule like the map
 * controls in Apple Maps: the current floor between an up and a down
 * button. Swiping anywhere on the capsule moves one floor, up for a floor
 * up and down for a floor down, as the arrows point — the map changes as
 * soon as the swipe is recognised, with a tick, rather than waiting for the
 * finger to lift. A tap on an arrow also steps one floor.
 */
export function FloorStepper({
  value,
  onChange,
  min,
  max,
  friendsAbove = false,
  friendsBelow = false,
  visible = true,
}: Props) {
  const theme = useTheme();
  // The strip's position in floors, mid-spring between one floor and the next.
  const position = useSharedValue(value);
  // The floor as the gesture sees it, on the UI thread. Updated at once when a
  // swipe fires, so a second swipe cannot start from a stale floor.
  const current = useSharedValue(value);
  const swiped = useSharedValue(false);

  // Follow a change made anywhere else — the buttons, opening a room on
  // another floor — as well as our own swipes.
  useEffect(() => {
    current.value = value;
    position.value = withSpring(value, SNAP);
  }, [value, current, position]);

  const pan = Gesture.Pan()
    .activeOffsetY([-SWIPE_DISTANCE, SWIPE_DISTANCE])
    .onStart(() => {
      swiped.value = false;
    })
    .onUpdate((event) => {
      if (swiped.value) return;
      swiped.value = true;
      // Up is a floor up. The other way round, with higher floors above the
      // number as in the building, read as reversed to people using it.
      const next = current.value + (event.translationY < 0 ? 1 : -1);
      if (next < min || next > max) return;
      current.value = next;
      scheduleOnRN(onChange, next);
      scheduleOnRN(hapticTick);
    });

  const stripStyle = useAnimatedStyle(() => ({
    // The strip lists floors from `min` down to `max`, so that it rolls up
    // to a higher floor, the way the finger went.
    transform: [{ translateY: -(position.value - min) * ROW }],
  }));
  const floors = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const atTop = value >= max;
  const atBottom = value <= min;

  return (
    <GlassSurface radius={WIDTH / 2} visible={visible} style={styles.surface}>
      {/* The detector is on a view of its own around the whole capsule, so a
          swipe works from the arrows as well as the number. */}
      <GestureDetector gesture={pan}>
        <Animated.View collapsable={false} style={styles.swipeArea}>
          <StepButton
            ios="chevron.up"
            android="keyboard_arrow_up"
            label={friendsAbove ? "Kerros ylös, kavereita ylempänä" : "Kerros ylös"}
            dot={friendsAbove ? "top" : undefined}
            disabled={atTop}
            onPress={() => onChange(value + 1)}
          />
          <Animated.View
            style={styles.window}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Kerros"
            accessibilityValue={{ text: `${value}. kerros` }}
            accessibilityActions={[
              { name: "increment" },
              { name: "decrement" },
            ]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === "increment" && !atTop)
                onChange(value + 1);
              if (event.nativeEvent.actionName === "decrement" && !atBottom)
                onChange(value - 1);
            }}
          >
            <Animated.View style={stripStyle}>
              {floors.map((floor) => (
                <View key={floor} style={styles.cell}>
                  <Text style={[styles.number, { color: theme.text }]}>
                    {floor}
                  </Text>
                </View>
              ))}
            </Animated.View>
          </Animated.View>
          <StepButton
            ios="chevron.down"
            android="keyboard_arrow_down"
            label={friendsBelow ? "Kerros alas, kavereita alempana" : "Kerros alas"}
            dot={friendsBelow ? "bottom" : undefined}
            disabled={atBottom}
            onPress={() => onChange(value - 1)}
          />
        </Animated.View>
      </GestureDetector>
    </GlassSurface>
  );
}

function StepButton({
  ios,
  android,
  label,
  dot,
  disabled,
  onPress,
}: {
  ios: ComponentProps<typeof PlatformSymbol>["ios"];
  android: ComponentProps<typeof PlatformSymbol>["android"];
  label: string;
  dot?: "top" | "bottom";
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => {
        tickSelection();
        onPress();
      }}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}
    >
      <PlatformSymbol
        ios={ios}
        android={android}
        size={15}
        weight="semibold"
        tintColor={disabled ? theme.textFaint : theme.textSecondary}
      />
      {dot ? (
        <View
          style={[
            styles.dot,
            dot === "top" ? styles.dotTop : styles.dotBottom,
            { backgroundColor: theme.accent },
          ]}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  surface: { width: WIDTH, alignItems: "center" },
  swipeArea: { width: "100%", alignItems: "center" },
  step: {
    width: "100%",
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.4 },
  dot: { position: "absolute", right: 9, width: 7, height: 7, borderRadius: 3.5 },
  dotTop: { top: 8 },
  dotBottom: { bottom: 8 },
  // Clips the strip to one number; the rest slide past out of sight.
  window: { height: ROW, width: "100%", overflow: "hidden" },
  cell: { height: ROW, alignItems: "center", justifyContent: "center" },
  // The system font, as the native map controls use, with figures of equal
  // width so the number doesn't shift sideways as it changes.
  number: { ...fonts.semiBold, fontSize: 19, fontVariant: ["tabular-nums"] },
});
