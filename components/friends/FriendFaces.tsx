import { AppText, useTheme } from "@/components/ui";
import { DEFAULT_USER_COLOR, radii } from "@/constants/theme";
import { fonts } from "@/constants/typography";
import { getReadableLabelColor } from "@/lib/color";
import { StyleSheet, View } from "react-native";

type Props = {
  friends: { id: string; name: string; color: string }[];
  size: number;
  /** The colour behind the faces, drawn as the gap where they overlap. */
  ring: string;
  /** How many faces before the rest become "+2". */
  max?: number;
};

/** Friends as a row of overlapping initials, in their own colours. */
export function FriendFaces({ friends, size, ring, max = 3 }: Props) {
  const theme = useTheme();
  if (friends.length === 0) return null;
  // One over the limit is shown rather than counted: "+1" takes a face's room.
  const shown = friends.length <= max + 1 ? friends : friends.slice(0, max);
  const rest = friends.length - shown.length;
  const face = {
    width: size,
    height: size,
    borderColor: ring,
    marginLeft: -Math.round(size * 0.25),
  };
  const text = { ...fonts.semiBold, fontSize: Math.round(size * 0.46), lineHeight: Math.round(size * 0.62) };

  // Read out by whatever holds it, which says what the friends are there for.
  return (
    <View style={[styles.row, { paddingLeft: Math.round(size * 0.25) }]} accessible={false}>
      {shown.map((friend) => {
        const color = friend.color || DEFAULT_USER_COLOR;
        return (
          <View key={friend.id} style={[styles.face, face, { backgroundColor: color }]}>
            <AppText allowFontScaling={false} style={[text, { color: getReadableLabelColor(color) }]}>
              {(friend.name.trim()[0] ?? "?").toLocaleUpperCase("fi-FI")}
            </AppText>
          </View>
        );
      })}
      {rest > 0 ? (
        <View style={[styles.face, face, { backgroundColor: theme.border }]}>
          <AppText allowFontScaling={false} color="textSecondary" style={text}>
            {`+${rest}`}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  face: {
    borderRadius: radii.pill,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
});
