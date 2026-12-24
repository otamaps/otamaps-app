import { PlatformSymbol } from "@/components/PlatformSymbol";
import { AppText, useTheme } from "@/components/ui";
import { useServerUnreachable } from "@/lib/serverStatus";
import { StyleSheet, View } from "react-native";

/**
 * One quiet line over saved data while the server cannot be reached, so an
 * old timetable or map is not taken for today's. Nothing at all otherwise.
 */
export function OfflineNotice() {
  const theme = useTheme();
  if (!useServerUnreachable()) return null;

  return (
    <View style={styles.row} accessibilityRole="alert">
      <PlatformSymbol
        ios="wifi.exclamationmark"
        android="cloud_off"
        size={16}
        tintColor={theme.textMuted}
      />
      <AppText variant="meta" color="textMuted" style={styles.text}>
        Palvelimeen ei saada yhteyttä. Näytetään tallennetut tiedot.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  text: { flex: 1 },
});
