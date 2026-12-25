import { Platform, StyleSheet, Switch, View } from "react-native";

import { AppText } from "./AppText";
import { Row } from "./Row";
import { useTheme } from "./theme";

/** A setting that is on or off, with a sentence on what it does. */
export function SettingSwitch({
  title,
  description,
  value,
  disabled = false,
  onValueChange,
}: {
  title: string;
  description: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <Row style={disabled ? styles.disabled : undefined}>
      <View style={styles.rowText}>
        <AppText variant="rowTitle">{title}</AppText>
        <AppText variant="meta" color="textMuted" style={styles.rowDescription}>
          {description}
        </AppText>
      </View>
      {/* The off state is left to the platform, which already draws the grey
          iOS uses for it; only the "on" tint is ours. On Android a solid blue
          track made the thumb sit badly on it, so the thumb takes the accent
          and the track a tint of it — the whole switch reads blue, with the
          thumb still visible. */}
      <Switch
        accessibilityLabel={title}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{
          false: undefined,
          true: Platform.OS === "ios" ? theme.accent : theme.accentTint,
        }}
        thumbColor={Platform.OS === "android" && value ? theme.accent : undefined}
      />
    </Row>
  );
}

const styles = StyleSheet.create({
  rowText: { flex: 1 },
  rowDescription: { marginTop: 4 },
  disabled: { opacity: 0.45 },
});
