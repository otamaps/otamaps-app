import {
  WILMA_DESTINATIONS,
  WILMA_SECTIONS,
} from "@/components/home/wilmaDestinations";
import {
  AppText,
  Row,
  RowIcon,
  Surface,
  useNativeHeader,
} from "@/components/ui";
import { Stack, router } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";

/**
 * Everything in Wilma besides the day, for Android. iOS lists the same
 * destinations in the "Wilma ⌄" dropdown at the leading end of the Wilma
 * tab's bar (`WilmaMenu`); on Android the bar's ⋮ button leads here instead,
 * and each destination is pushed with a back arrow.
 */
export default function WilmaMoreScreen() {
  const header = useNativeHeader({ title: "Wilma" });
  return (
    <>
      <Stack.Screen options={header} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {WILMA_SECTIONS.map((section) => (
          <Surface key={section} title={section} style={styles.section}>
            {WILMA_DESTINATIONS.filter((d) => d.section === section).map(
              (destination) => (
                <Row
                  key={destination.path}
                  onPress={() => router.push(destination.path as never)}
                  accessibilityLabel={destination.title}
                >
                  <RowIcon
                    ios={destination.ios}
                    android={destination.android}
                    color={destination.color}
                  />
                  <AppText variant="rowTitle" style={styles.text}>
                    {destination.title}
                  </AppText>
                </Row>
              ),
            )}
          </Surface>
        ))}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingVertical: 16 },
  text: { flex: 1, marginLeft: 12 },
  section: { marginBottom: 24 },
});
