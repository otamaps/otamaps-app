import { AppText, Row, StateView, useNativeHeader, useTheme } from "@/components/ui";
import { fonts } from "@/constants/typography";
import { fetchMessageRecipients, type WilmaMessageRecipient } from "@/lib/wilma/graphqlClient";
import { wilmaPageErrorText } from "@/lib/wilma/wilmaErrors";
import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshControl, SectionList, StyleSheet, View } from "react-native";

/**
 * Who a new message goes to: the first step after the pencil in Viestit, and
 * a tap on a person is the whole of it.
 *
 * A page of its own rather than the teachers page. There a tap opens the
 * teacher's timetable and writing is behind a swipe, so the pencil led to a
 * list where writing was the one thing nobody found.
 */
export default function RecipientsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const [recipients, setRecipients] = useState<WilmaMessageRecipient[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (!refresh) setLoading(true);
    setError(null);
    try {
      setRecipients(await fetchMessageRecipients({ forceRefresh: refresh }));
    } catch (caught: unknown) {
      setError(wilmaPageErrorText(caught, "Vastaanottajien lataus epäonnistui."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sections = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("fi-FI");
    const found = recipients
      .filter(
        (item) =>
          !needle || `${item.name} ${item.code} ${item.category}`.toLocaleLowerCase("fi-FI").includes(needle),
      )
      .sort((a, b) => a.name.localeCompare(b.name, "fi-FI"));
    return [
      { title: "Omat opettajat", data: found.filter((item) => item.isOwnTeacher) },
      { title: "Muut", data: found.filter((item) => !item.isOwnTeacher) },
    ].filter((section) => section.data.length > 0);
  }, [query, recipients]);

  const header = useNativeHeader({
    title: "Kenelle?",
    background: "card",
    searchPlaceholder: "Hae nimellä tai lyhenteellä",
    onSearch: setQuery,
  });

  return (
    <>
      <Stack.Screen options={header} />
      <SectionList
        sections={loading || error ? [] : sections}
        keyExtractor={(item) => `${item.id}:${item.schoolId}`}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        // Without this, a tap with the keyboard up only closes the keyboard.
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load(true);
            }}
            tintColor={theme.accent}
          />
        }
        ListEmptyComponent={
          loading ? (
            <StateView loading />
          ) : error ? (
            <StateView
              icon="error-outline"
              message={error}
              actionLabel="Yritä uudelleen"
              onAction={() => void load()}
            />
          ) : (
            <StateView message={query.trim() ? "Ei hakutuloksia" : "Ei vastaanottajia"} />
          )
        }
        renderSectionHeader={({ section }) => (
          <AppText variant="meta" color="textMuted" accessibilityRole="header" style={styles.heading}>
            {section.title}
          </AppText>
        )}
        renderItem={({ item }) => (
          <Row
            chevron={false}
            accessibilityLabel={`Kirjoita viesti: ${item.name}`}
            onPress={() =>
              router.push({
                pathname: "/wilma/compose",
                params: {
                  recipientId: String(item.id),
                  schoolId: String(item.schoolId),
                  name: item.name,
                  code: item.code,
                },
              })
            }
          >
            <View style={styles.text}>
              <AppText variant="rowTitle" numberOfLines={1}>
                {item.name}
              </AppText>
              <AppText variant="meta" color="textMuted" numberOfLines={1} style={styles.detail}>
                {[item.code, item.category].filter(Boolean).join(" · ")}
              </AppText>
            </View>
          </Row>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 24 },
  heading: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6, ...fonts.semiBold },
  text: { flex: 1 },
  detail: { marginTop: 2 },
});
