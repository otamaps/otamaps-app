import { AppText, StateView, useNativeHeader, useTheme } from "@/components/ui";
import { fetchMessage, MessageDetail } from "@/lib/wilma/graphqlClient";
import { wilmaPageErrorText } from "@/lib/wilma/wilmaErrors";
import { buildMessageThreadHtml, messageReplyCountLabel } from "@/lib/wilma/messageThread";
import { openExternalUrl } from "@/lib/openExternalUrl";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

export default function MessageScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { id, subject, sender } = useLocalSearchParams<{
    id: string;
    subject?: string;
    sender?: string;
  }>();

  const [detail, setDetail] = useState<MessageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Bumped by every load and by leaving the screen, so an answer that
  // arrives after either is dropped rather than written over newer state.
  const generation = useRef(0);

  // Fetched again on every focus so a reply just sent shows in the thread.
  // The spinner is only for the first load: coming back from the reply
  // screen refreshes the thread in place instead of blanking it.
  const load = useCallback(() => {
    const current = ++generation.current;
    const messageId = Number(id);
    if (!Number.isInteger(messageId) || messageId <= 0) {
      setError("Virheellinen viestin tunniste.");
      setLoading(false);
      return;
    }
    setError(null);
    fetchMessage(messageId)
      .then((nextDetail) => {
        if (current === generation.current) setDetail(nextDetail);
      })
      .catch((caught: unknown) => {
        if (current === generation.current) {
          setError(wilmaPageErrorText(caught, "Viestin lataus epäonnistui."));
        }
      })
      .finally(() => {
        if (current === generation.current) setLoading(false);
      });
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        generation.current += 1;
      };
    }, [load]),
  );

  const retry = useCallback(() => {
    setLoading(true);
    load();
  }, [load]);

  const headerTitle = detail?.subject ?? subject ?? "Viesti";
  const threadSender = detail?.sender || sender || "";
  const replyLabel = detail ? messageReplyCountLabel(detail.replies.length) : "";
  const headerSubtitle = [threadSender, replyLabel].filter(Boolean).join(" · ");

  const header = useNativeHeader({
    title: headerTitle,
    background: "flat",
    large: false,
    action:
      detail && id
        ? {
            icon: "arrowshape.turn.up.left",
            androidIcon: "reply",
            accessibilityLabel: "Vastaa viestiketjuun",
            onPress: () =>
              router.push({
                pathname: "/wilma/reply" as never,
                params: { messageId: id, subject: headerTitle, sender: threadSender },
              }),
          }
        : undefined,
  });

  return (
    <>
      <Stack.Screen options={header} />
      <View style={styles.body}>
        {/* A thread already on screen stays there when a refresh on focus
            fails; the error replaces only a thread that never loaded. */}
        {detail ? (
          <>
            {!!headerSubtitle && (
              // The native bar has room for one line, and the subject already
              // takes it — the sender and reply count move down here instead
              // of being dropped.
              <View
                style={[
                  styles.subtitle,
                  { backgroundColor: theme.card, borderBottomColor: theme.border },
                ]}
              >
                <AppText variant="meta" color="textMuted" numberOfLines={1}>
                  {headerSubtitle}
                </AppText>
              </View>
            )}
            <WebView
              source={{ html: buildMessageThreadHtml(detail, theme.isDark, sender ?? "") }}
              javaScriptEnabled={false}
              domStorageEnabled={false}
              style={[styles.web, { backgroundColor: theme.bgFlat }]}
              scrollEnabled
              showsVerticalScrollIndicator={false}
              originWhitelist={["*"]}
              onShouldStartLoadWithRequest={(request) => {
                if (request.url === "about:blank" || request.url.startsWith("data:")) return true;
                if (request.url.startsWith("http://") || request.url.startsWith("https://")) {
                  void openExternalUrl(request.url);
                }
                return false;
              }}
            />
          </>
        ) : loading ? (
          <StateView loading />
        ) : error ? (
          <StateView
            icon="error-outline"
            message={error}
            actionLabel="Yritä uudelleen"
            onAction={retry}
          />
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  subtitle: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  web: { flex: 1 },
});
