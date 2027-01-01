import { DEFAULT_USER_COLOR } from "@/constants/theme";
import { fonts } from "@/constants/typography";
import { glyphFor, initialOf, ownFaceFor, SMALLEST_FIGURE } from "@/lib/avatarCore";
import { darkenUntilClear, getReadableLabelColor, mixColors } from "@/lib/color";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G, Path } from "react-native-svg";

type Props = {
  /** Whose picture it is. Until it is known, only the letter is drawn. */
  id: string | null | undefined;
  name: string | null | undefined;
  color: string | null | undefined;
  size: number;
};

/** A person, wherever one is shown. Read out by whatever holds it, which has the name. */
export function Avatar({ id, name, color, size }: Props) {
  const fill = color || DEFAULT_USER_COLOR;
  const disc = { width: size, height: size, borderRadius: size / 2 };

  if (!id || size < SMALLEST_FIGURE) {
    return (
      <View accessible={false} style={[styles.disc, disc, { backgroundColor: fill }]}>
        <Text
          allowFontScaling={false}
          style={[styles.letter, { color: getReadableLabelColor(fill), fontSize: size * 0.43 }]}
        >
          {initialOf(name)}
        </Text>
      </View>
    );
  }

  const ownFace = ownFaceFor(id);
  const backdrop = mixColors(fill, "#ffffff", 0.8);

  return (
    <View accessible={false} style={[styles.disc, disc, { backgroundColor: backdrop }]}>
      <Svg width={size} height={size} viewBox="0 0 72 72">
        <G transform="translate(22.8 15) scale(1.1)">
          <Path d={ownFace ?? glyphFor(id)} fill={darkenUntilClear(fill, backdrop)} fillRule="evenodd" />
        </G>
        {ownFace ? null : <Circle cx={36} cy={100} r={46} fill={mixColors(fill, "#000000", 0.5)} />}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
  letter: { ...fonts.semiBold, includeFontPadding: false },
});
