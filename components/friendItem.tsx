import { fonts } from "@/constants/typography";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import { nativeListColors } from "@/components/sheets/sheetTheme";
import { useTheme } from "@/components/ui";
import { getReadableLabelColor } from "@/lib/color";
import { friendPlaceLabel } from "@/lib/friendPresenceCore";
import type { PlacedFriend } from "@/lib/friendsHandler";
import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

interface FriendItemProps {
  friend: PlacedFriend;
  /** The time the ages are counted from, shared by every row. */
  now: Date;
  onPress?: () => void;
}

/**
 * One friend in the map sheet's list, laid out as a native list row: a round
 * avatar, the name in the system font, where they are and when in secondary
 * text beneath, and the system chevron. Separators come from the list.
 */
const FriendItem: React.FC<FriendItemProps> = ({ friend, now, onPress }) => {
  const theme = useTheme();
  const list = nativeListColors(theme.isDark);
  const { kind } = friend.place;
  const placeLabel = friendPlaceLabel(friend.place, now);
  const avatar = friend.color || "#2b7fff";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${friend.name}, ${placeLabel}`}
      style={({ pressed }) => [
        styles.row,
        // A UIKit cell highlights by filling, not by fading.
        pressed && { backgroundColor: list.highlight },
      ]}
      onPress={onPress}
    >
      <View style={[styles.avatar, { backgroundColor: avatar }]}>
        <Text style={[styles.initial, { color: getReadableLabelColor(avatar) }]}>
          {friend.name.charAt(0).toUpperCase()}
        </Text>
      </View>
      <View style={styles.text}>
        <Text style={[styles.name, { color: list.label }]} numberOfLines={1}>
          {friend.name}
        </Text>
        <View style={styles.subtitleLine}>
          {/* Green where they are, fading once it is a while ago, and hollow
              where only the timetable puts them. */}
          <View
            style={[
              styles.statusDot,
              kind === "lesson"
                ? [styles.lessonDot, { borderColor: list.secondaryLabel }]
                : {
                    backgroundColor:
                      kind === "unknown" ? theme.textFaint : theme.map.free,
                  },
              kind === "recent" && styles.recentDot,
            ]}
          />
          <Text
            style={[styles.subtitle, { color: list.secondaryLabel }]}
            numberOfLines={1}
          >
            {placeLabel}
          </Text>
        </View>
      </View>
      <PlatformSymbol
        ios="chevron.right"
        android="chevron_right"
        size={13}
        weight="semibold"
        tintColor={list.tertiaryLabel}
      />
    </Pressable>
  );
};

/** Where a row's separator starts: past the avatar, under the text. */
export const FRIEND_ROW_SEPARATOR_INSET = 16 + 40 + 12;

// Type set through `fonts`, so it follows `IOS_TYPEFACE` with the rest of the app.
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  initial: { ...fonts.semiBold, fontSize: 17 },
  text: { flex: 1 },
  name: { ...fonts.regular, fontSize: 17 },
  subtitleLine: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 3 },
  subtitle: { ...fonts.regular, fontSize: 13, flexShrink: 1 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  recentDot: { opacity: 0.5 },
  lessonDot: { borderWidth: 1.5 },
});

export default FriendItem;
