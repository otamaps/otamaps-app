import { PlatformSymbol } from "@/components/PlatformSymbol";
import { useTheme } from "@/components/ui";
import { fonts } from "@/constants/typography";
import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { GlassSurface, HAS_LIQUID_GLASS } from "./GlassSurface";

/** The capsules' width, and the height of each button in them. */
const WIDTH = 44;
const ROW = 40;

type ViewControlsProps = {
  is3D: boolean;
  onToggle3D: () => void;
  /** Whether the map is resting on your own position. */
  centered: boolean;
  /** Your position is known, so there is somewhere to go. */
  canLocate: boolean;
  onLocate: () => void;
  visible?: boolean;
};

/**
 * The view buttons Apple Maps stacks in its top corner: the 2D/3D switch,
 * which names the view it switches to, and the location button, filled while
 * the map is on you.
 */
export function MapViewControls({
  is3D,
  onToggle3D,
  centered,
  canLocate,
  onLocate,
  visible = true,
}: ViewControlsProps) {
  const theme = useTheme();
  return (
    <GlassSurface radius={WIDTH / 2} visible={visible} style={styles.capsule}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={is3D ? "Näytä kartta 2D:nä" : "Näytä kartta 3D:nä"}
        onPress={() => {
          void Haptics.selectionAsync();
          onToggle3D();
        }}
        disabled={!visible}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Text style={[styles.modeText, { color: theme.text }]}>
          {is3D ? "2D" : "3D"}
        </Text>
      </Pressable>
      <View style={[styles.divider, { backgroundColor: theme.border }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Keskitä kartta omaan sijaintiin"
        accessibilityState={{ disabled: !canLocate, selected: centered }}
        disabled={!canLocate || !visible}
        onPress={onLocate}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <PlatformSymbol
          ios={centered ? "location.fill" : "location"}
          android={centered ? "my_location" : "location_searching"}
          size={18}
          tintColor={
            centered ? theme.accent : canLocate ? theme.textSecondary : theme.textFaint
          }
        />
      </Pressable>
    </GlassSurface>
  );
}

type FloorListProps = {
  value: number;
  onChange: (floor: number) => void;
  min: number;
  max: number;
  /** How many friends are on each floor; shown on floors other than this one. */
  friendCounts: Record<number, number>;
  /** The floor you are on, when the beacons know it. */
  myFloor: number | null;
  visible?: boolean;
};

/**
 * Every floor at once, top floor first, as Apple Maps lists the levels of an
 * indoor venue. A badge counts the friends on a floor you are not looking at,
 * and an arrow marks the floor you are on.
 */
export function FloorList({
  value,
  onChange,
  min,
  max,
  friendCounts,
  myFloor,
  visible = true,
}: FloorListProps) {
  const theme = useTheme();
  const floors = Array.from({ length: max - min + 1 }, (_, i) => max - i);
  return (
    <GlassSurface radius={WIDTH / 2} visible={visible} style={styles.floorCapsule}>
      {floors.map((floor) => {
        const selected = floor === value;
        const count = selected ? 0 : (friendCounts[floor] ?? 0);
        const here = myFloor === floor;
        const label = [
          `${floor}. kerros`,
          here ? "olet täällä" : null,
          count > 0 ? `${count} ${count === 1 ? "kaveri" : "kaveria"}` : null,
        ]
          .filter(Boolean)
          .join(", ");
        return (
          <Pressable
            key={floor}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            disabled={!visible}
            onPress={() => {
              if (selected) return;
              void Haptics.selectionAsync();
              onChange(floor);
            }}
            style={({ pressed }) => [
              styles.floorButton,
              !HAS_LIQUID_GLASS && pressed && styles.pressed,
            ]}
          >
            <View
              style={[
                styles.floorDisc,
                selected && { backgroundColor: theme.text },
              ]}
            >
              <Text
                style={[
                  styles.floorText,
                  { color: selected ? theme.bg : theme.text },
                  selected && fonts.bold,
                ]}
              >
                {floor}
              </Text>
            </View>
            {count > 0 ? (
              <View style={[styles.badge, { backgroundColor: theme.map.soon }]}>
                <Text style={[styles.badgeText, { color: theme.map.pinRing }]}>
                  {count}
                </Text>
              </View>
            ) : null}
            {here ? (
              <View style={styles.hereMark}>
                <PlatformSymbol
                  ios="location.fill"
                  android="near_me"
                  size={9}
                  tintColor={theme.accent}
                />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  capsule: { width: WIDTH, alignItems: "center" },
  floorCapsule: { width: WIDTH, alignItems: "center", paddingVertical: 4 },
  button: {
    width: WIDTH,
    height: ROW,
    alignItems: "center",
    justifyContent: "center",
  },
  divider: { height: StyleSheet.hairlineWidth, width: WIDTH - 16 },
  pressed: { opacity: 0.4 },
  // Figures of equal width, so "2D" and "3D" sit in the same place.
  modeText: { ...fonts.semiBold, fontSize: 15, fontVariant: ["tabular-nums"] },
  floorButton: {
    width: WIDTH,
    height: ROW,
    alignItems: "center",
    justifyContent: "center",
  },
  floorDisc: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  floorText: { ...fonts.semiBold, fontSize: 16, fontVariant: ["tabular-nums"] },
  badge: {
    position: "absolute",
    top: 3,
    right: 3,
    minWidth: 15,
    height: 15,
    borderRadius: 7.5,
    paddingHorizontal: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { ...fonts.bold, fontSize: 10 },
  hereMark: { position: "absolute", bottom: 4, right: 4 },
});
