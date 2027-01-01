import {
  AppText,
  Row,
  SegmentedControl,
  StateView,
  useNativeHeader,
  useTheme,
  type Theme,
  useSelectorSwipe,
} from "@/components/ui";
import { GestureDetector } from "react-native-gesture-handler";
import { radii } from "@/constants/theme";
import { fonts } from "@/constants/typography";
import {
  fetchMessages,
  WilmaMessage,
  WilmaMessageFolder,
} from "@/lib/wilma/graphqlClient";
import { messageStatus } from "@/lib/wilma/messageStatusCore";
import { wilmaPageErrorText } from "@/lib/wilma/wilmaErrors";
import { formatLocalISO } from "@/lib/wilma/scheduleDates";
import { scopeBarIn, SearchScopeBar } from "@/modules/search-scope-bar";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";

// ── Helpers ────────────────────────────────────────────────────────────────────

const WEEKDAY_SHORT = ["Su", "Ma", "Ti", "Ke", "To", "Pe", "La"];

const FOLDERS = [
  ["INBOX", "Saapuneet"],
  ["OUTBOX", "Lähetetyt"],
  ["APPOINTMENTS", "Kutsut"],
] as const;

/**
 * Relative timestamp label:
 *   – today      → "16:15"
 *   – yesterday  → "Eilen"
 *   – this week  → "Ma" (weekday abbreviation)
 *   – older      → "21.5."
 */
function formatTimestamp(ts: string): string {
  const d = new Date(ts.replace(" ", "T"));
  if (isNaN(d.getTime())) return ts;

  // Local calendar dates, not `toISOString()`: in UTC a Finnish evening is
  // still the previous day, so a message sent at 23:30 and read at 00:30 fell
  // on the same UTC day and was labelled with a time instead of "Eilen".
  const now = new Date();
  const todayStr = formatLocalISO(now);
  const msgStr = formatLocalISO(d);

  if (msgStr === todayStr) {
    return d.toLocaleTimeString("fi-FI", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (msgStr === formatLocalISO(yesterday)) return "Eilen";

  const daysDiff = Math.floor(
    (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24),
  );
  if (daysDiff < 7) return WEEKDAY_SHORT[d.getDay()];

  return `${d.getDate()}.${d.getMonth() + 1}.`;
}

/** Full date+time for the detail subtitle ("21.5.2026 klo 16:15"). */
function fullTimestamp(ts: string): string {
  const d = new Date(ts.replace(" ", "T"));
  if (isNaN(d.getTime())) return ts;
  const date = d.toLocaleDateString("fi-FI", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
  });
  const time = d.toLocaleTimeString("fi-FI", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date} klo ${time}`;
}

// ── Message row ───────────────────────────────────────────────────────────────

/**
 * One message, laid out as Mail lays out the inbox: the sender and the time
 * on the first line, the subject under them, and a blue dot in the leading
 * margin while it is unread. An invitation's sign-up status is a line of
 * text under the subject, in the accent while there is something to do.
 */
function MessageRow({
  msg,
  theme,
  onPress,
}: {
  msg: WilmaMessage;
  theme: Theme;
  onPress: () => void;
}) {
  const senderLine =
    msg.folder === "outbox"
      ? msg.recipients.map((recipient) => recipient.name).join(", ") ||
        msg.recipient ||
        "Vastaanottaja piilotettu"
      : msg.senders.map((sender) => sender.name).join(", ") || msg.sender;
  const status = messageStatus(msg.applying);
  const replies =
    msg.replies > 0
      ? `${msg.replies} ${msg.replies === 1 ? "vastaus" : "vastausta"}`
      : "";

  return (
    <Row
      style={styles.row}
      onPress={onPress}
      chevron={false}
      accessibilityLabel={[
        msg.isUnread ? "Lukematon" : "",
        senderLine,
        msg.subject,
        fullTimestamp(msg.timestamp),
        status?.label ?? "",
        replies,
      ]
        .filter(Boolean)
        .join(", ")}
    >
      <View style={styles.dotColumn}>
        {msg.isUnread ? (
          <View style={[styles.dot, { backgroundColor: theme.accent }]} />
        ) : null}
      </View>

      <View style={styles.text}>
        <View style={styles.topLine}>
          <AppText
            variant="rowTitle"
            numberOfLines={1}
            style={[styles.sender, msg.isUnread ? fonts.semiBold : fonts.regular]}
          >
            {senderLine}
          </AppText>
          <AppText variant="caption" color="textMuted" style={styles.time}>
            {formatTimestamp(msg.timestamp)}
          </AppText>
        </View>
        <AppText
          variant="bodySmall"
          color={msg.isUnread ? "text" : "textSecondary"}
          numberOfLines={1}
          style={styles.subject}
        >
          {msg.subject}
        </AppText>
        {status || replies ? (
          <AppText variant="caption" color="textMuted" numberOfLines={1} style={styles.meta}>
            {status ? (
              <AppText
                variant="caption"
                color={status.tone === "action" ? "accent" : "textMuted"}
                style={status.tone === "action" ? fonts.medium : undefined}
              >
                {status.label}
              </AppText>
            ) : null}
            {status && replies ? " · " : ""}
            {replies}
          </AppText>
        ) : null}
      </View>
    </Row>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function MessagesScreen() {
  const router = useRouter();
  const theme = useTheme();

  const [messages, setMessages] = useState<WilmaMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [folder, setFolder] = useState<WilmaMessageFolder>("INBOX");

  const load = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        setMessages(await fetchMessages(folder, { forceRefresh: isRefresh }));
      } catch (e: unknown) {
        setError(wilmaPageErrorText(e, "Viestien lataus epäonnistui."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [folder],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Sending a message comes back to this same page, so the sent folder is read
  // again on the way in, or the new message would be missing from it. Quietly:
  // the list on screen stays put, and a failure leaves it as it was.
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!visited.current) {
        visited.current = true;
        return;
      }
      if (folder !== "OUTBOX") return;
      let gone = false;
      fetchMessages(folder)
        .then((sent) => {
          if (!gone) setMessages(sent);
        })
        .catch(() => undefined);
      return () => {
        gone = true;
      };
    }, [folder]),
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void load(true);
  }, [load]);

  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("fi-FI");
    if (!needle) return messages;
    return messages.filter((msg) =>
      [msg.subject, msg.sender, ...msg.senders.map((s) => s.name)].some(
        (field) => field?.toLocaleLowerCase("fi-FI").includes(needle),
      ),
    );
  }, [messages, query]);

  // A large title with the list as the screen's root, the search field under
  // it, and the folders in the bar as its scope bar — as the teachers page.
  const header = useNativeHeader({
    // Back by swiping only from the first option; elsewhere a sideways swipe
    // changes the option.
    swipeBack: folder === FOLDERS[0][0],
    title: "Viestit",
    background: "card",
    searchPlaceholder: "Hae aiheella tai lähettäjällä",
    onSearch: setQuery,
    action: {
      icon: "square.and.pencil",
      androidIcon: "edit",
      accessibilityLabel: "Uusi viesti",
      onPress: () => router.push("/wilma/recipients" as never),
    },
  });

  const scopeInBar = scopeBarIn(header);
  const swipe = useSelectorSwipe(FOLDERS, folder, setFolder);

  return (
    <>
      <Stack.Screen options={header} />
      <GestureDetector gesture={swipe}>
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={
          scopeInBar ? null : (
            <SegmentedControl
              value={folder}
              onChange={setFolder}
              options={FOLDERS}
            />
          )
        }
        data={loading || error ? [] : shown}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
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
            <StateView
              icon={query.trim() ? "search-off" : "mail-outline"}
              message={
                query.trim()
                  ? `Ei tuloksia haulle ”${query.trim()}”.`
                  : "Ei viestejä"
              }
            />
          )
        }
        renderItem={({ item }) => (
          <MessageRow
            msg={item}
            theme={theme}
            onPress={() =>
              router.push({
                pathname: "/wilma/message",
                params: {
                  id: String(item.id),
                  subject: item.subject,
                  sender: item.senders[0]?.name ?? item.sender,
                },
              })
            }
          />
        )}
      />
      </GestureDetector>
      {/* After the list, not before: UIKit attaches the large title, search
          field and scroll-edge effect to the first scroll view in the
          screen, and this view draws nothing but would be first. */}
      {scopeInBar ? (
        <SearchScopeBar value={folder} onChange={setFolder} options={FOLDERS} />
      ) : null}
    </>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  // The dot hangs in the leading margin, so the text of read and unread
  // rows lines up: the row's own 16pt inset is split around it.
  row: { alignItems: "flex-start", paddingLeft: 4, gap: 2 },
  dotColumn: { width: 12, alignItems: "center", paddingTop: 7 },
  dot: { width: 9, height: 9, borderRadius: radii.pill },
  text: { flex: 1 },
  topLine: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  sender: { flex: 1 },
  time: { fontVariant: ["tabular-nums"] },
  subject: { marginTop: 1 },
  meta: { marginTop: 3 },
});
