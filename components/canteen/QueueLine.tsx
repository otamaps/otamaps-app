import { PlaceDisc } from "@/components/map/MapSheetCards";
import { useTheme } from "@/components/ui";
import { QUEUE_LEVEL_COLORS, type QueueLevel } from "@/lib/queueService";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";

const PEOPLE = 12;
/** How many of them stand in line at each level. Even no queue has someone eating. */
const IN_LINE: Record<QueueLevel, number> = { 1: 1, 2: 3, 3: 6, 4: 9, 5: PEOPLE };
const STEP_MS = 35;

function Figure({ colour }: { colour: string }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 16 30">
      <Circle cx={8} cy={5} r={4.5} fill={colour} />
      <Path d="M1.5 19.5a6.5 6.5 0 0 1 13 0V27a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3z" fill={colour} />
    </Svg>
  );
}

function Person({ index, standing, colour }: { index: number; standing: boolean; colour: string }) {
  const theme = useTheme();
  const shown = useSharedValue(0);
  useEffect(() => {
    // They come one after another from the food outwards.
    shown.value = withDelay(standing ? index * STEP_MS : 0, withTiming(standing ? 1 : 0, { duration: 240 }));
  }, [index, shown, standing]);
  const style = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <View style={styles.person}>
      <Figure colour={theme.border} />
      <Animated.View style={[StyleSheet.absoluteFill, style]}>
        <Figure colour={colour} />
      </Animated.View>
    </View>
  );
}

/**
 * The queue as people in line for the food, as the map shows it. The ones not
 * there stay as pale places, so that the length reads against a full line.
 * Without a level every place is empty: no queue is made up.
 */
export function QueueLine({ level }: { level: QueueLevel | null }) {
  const theme = useTheme();
  const inLine = level == null ? 0 : IN_LINE[level];
  return (
    <View style={styles.line} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <PlaceDisc
        glyph={{ ios: "fork.knife", android: "restaurant" }}
        fill={theme.lunchFill}
        tint={theme.lunchText}
        size={40}
      />
      <View style={styles.people}>
        {Array.from({ length: PEOPLE }, (_, index) => (
          <Person
            key={index}
            index={index}
            standing={index < inLine}
            colour={level == null ? theme.border : QUEUE_LEVEL_COLORS[level]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 14 },
  people: { flex: 1, flexDirection: "row", justifyContent: "space-between" },
  person: { width: 16, height: 30 },
});
