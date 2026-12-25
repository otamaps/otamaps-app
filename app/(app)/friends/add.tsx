import { askForBackgroundLocation } from "@/components/friends/BackgroundLocationPrompt";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import {
  Pressable,
  AppText,
  Button,
  Row,
  SegmentedControl,
  StateView,
  useNativeHeader,
  useSelectorSwipe,
  useTheme,
} from "@/components/ui";
import { radii } from "@/constants/theme";
import { fonts } from "@/constants/typography";
import {
  acceptFriendRequest,
  fetchIncomingRequesters,
  findUserByFriendCode,
  rejectFriendRequest,
  sendFriendRequest,
  type FriendCandidate,
  type FriendCodeRelation,
} from "@/lib/friendsHandler";
import { shouldAskForBackgroundLocation } from "@/lib/friendSharing";
import { reportHandledError } from "@/lib/sentry";
import { Stack, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { GestureDetector } from "react-native-gesture-handler";

type SearchResult = { user: FriendCandidate; relation: FriendCodeRelation };

const AddFriendScreen = () => {
  const theme = useTheme();
  const { tab: initialTab } = useLocalSearchParams<{ tab?: string }>();
  const [activeTab, setActiveTab] = useState<"add" | "requests">(
    initialTab === "requests" ? "requests" : "add"
  );

  const [code, setCode] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [isSending, setIsSending] = useState(false);
  // The code currently in the field. A search that settles after the user
  // has corrected a digit belongs to the old code and must not be shown
  // under the new one.
  const latestCode = useRef("");

  const [requesters, setRequesters] = useState<FriendCandidate[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(true);
  const [requestsFailed, setRequestsFailed] = useState(false);
  // The request being accepted or rejected, so its buttons cannot be tapped
  // twice while the first tap is still on its way.
  const [pendingId, setPendingId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setIsLoadingRequests(true);
    setRequestsFailed(false);
    try {
      setRequesters(await fetchIncomingRequesters());
    } catch (error) {
      reportHandledError(error, { area: "friends", operation: "load_requests" });
      setRequestsFailed(true);
    } finally {
      setIsLoadingRequests(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleSearch = async (searchCode: string) => {
    setIsSearching(true);
    setSearchFailed(false);

    // At least half a second, so a fast answer does not flash past.
    const delay = new Promise((resolve) => setTimeout(resolve, 500));
    try {
      const [found] = await Promise.all([
        findUserByFriendCode(searchCode),
        delay,
      ]);
      if (latestCode.current !== searchCode) return;
      setResult(found);
    } catch (error) {
      if (latestCode.current !== searchCode) return;
      reportHandledError(error, { area: "friends", operation: "find_by_code" });
      setResult(null);
      setSearchFailed(true);
    } finally {
      if (latestCode.current === searchCode) setIsSearching(false);
    }
  };

  const handleChangeCode = (value: string) => {
    latestCode.current = value;
    setCode(value);
    setResult(null);
    setSearchFailed(false);
    if (value.length === 6) {
      void handleSearch(value);
    } else {
      setIsSearching(false);
    }
  };

  const handleAddFriend = async (friendId: string) => {
    setIsSending(true);
    try {
      const sent = await sendFriendRequest(friendId);
      if (!sent) return;
      setResult((prev) =>
        prev && prev.user.id === friendId ? { ...prev, relation: "request" } : prev
      );
    } catch (error) {
      reportHandledError(error, { area: "friends", operation: "send_request" });
      Alert.alert(
        "Ei onnistunut",
        "Kaveripyynnön lähetys epäonnistui. Yritä uudelleen."
      );
    } finally {
      setIsSending(false);
    }
  };

  // The row leaves the list only once the database has taken the answer, so
  // a failed tap offline does not make the request vanish and come back on
  // the next visit.
  const handleAnswerRequest = async (requesterId: string, accept: boolean) => {
    setPendingId(requesterId);
    try {
      if (accept) {
        await acceptFriendRequest(requesterId);
        // Somebody can see you from now on, which is when it starts to matter
        // that they only do while the app is open.
        void shouldAskForBackgroundLocation()
          .then((ask) => {
            if (ask) askForBackgroundLocation();
          })
          .catch(() => undefined);
      } else {
        await rejectFriendRequest(requesterId);
      }
      setRequesters((prev) => prev.filter((r) => r.id !== requesterId));
    } catch (error) {
      reportHandledError(error, {
        area: "friends",
        operation: accept ? "accept_request" : "reject_request",
      });
      Alert.alert(
        "Ei onnistunut",
        "Pyynnön käsittely epäonnistui. Yritä uudelleen."
      );
    } finally {
      setPendingId(null);
    }
  };

  // Compact, not large: there is no scroll view at the root for a large
  // title to collapse against. "flat" is the white/near-black this page
  // already uses, so the bar blends into it.
  const header = useNativeHeader({
    // Back by swiping only from the first option; elsewhere a sideways swipe
    // changes the option.
    swipeBack: activeTab === "add",
    title: "Kaverit",
    background: "flat",
    large: false,
  });

  const tabOptions = [
    ["add", "Lisää kaveri"],
    [
      "requests",
      requesters.length > 0
        ? `Kaveripyynnöt (${requesters.length})`
        : "Kaveripyynnöt",
    ],
  ] as const;
  const swipe = useSelectorSwipe(tabOptions, activeTab, setActiveTab);

  const showResult = code.length === 6 && !isSearching;
  const buttonTitle =
    result?.relation === "friends"
      ? "Kaverisi"
      : result?.relation === "request"
        ? "Pyydetty"
        : "Lisää kaveri";

  return (
    <GestureDetector gesture={swipe}>
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: theme.bgFlat }]}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={100}
      >
        <Stack.Screen options={header} />

        {/* The app's selector: the system segmented control, under the bar. */}
        <SegmentedControl
          value={activeTab}
          onChange={setActiveTab}
          options={tabOptions}
        />

        {activeTab === "add" && (
          <View style={styles.content}>
            <AppText variant="heading3" style={styles.centred}>
              Anna kaverisi koodi
            </AppText>
            <AppText
              variant="body"
              color="textSecondary"
              style={[styles.centred, styles.subtitle]}
            >
              Kysy kaverilta hänen 6-numeroinen koodinsa.
            </AppText>

            <TextInput
              style={[
                styles.input,
                {
                  color: theme.text,
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                },
              ]}
              value={code}
              onChangeText={handleChangeCode}
              placeholder="123456"
              placeholderTextColor={theme.placeholder}
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
              selectionColor={theme.accent}
              accessibilityLabel="Kaverin koodi"
            />

            {code.length === 6 && isSearching ? (
              <View style={styles.result}>
                <StateView loading />
              </View>
            ) : null}

            {showResult && searchFailed ? (
              <View style={styles.result}>
                <StateView
                  icon="cloud-off"
                  message="Haku epäonnistui."
                  actionLabel="Yritä uudelleen"
                  onAction={() => void handleSearch(code)}
                />
              </View>
            ) : null}

            {showResult && !searchFailed && result === null ? (
              <View style={styles.result}>
                <StateView
                  icon="travel-explore"
                  message={"Kaveria ei löytynyt.\nTarkista koodi ja kokeile uudelleen."}
                />
              </View>
            ) : null}

            {showResult && result && result.relation !== "self" ? (
              <View style={styles.result}>
                <PlatformSymbol
                  ios="person.crop.circle.fill"
                  android="account_circle"
                  size={48}
                  tintColor={theme.accent}
                />
                <AppText variant="title" style={[styles.centred, styles.name]}>
                  {result.user.name}
                </AppText>
                {result.user.class ? (
                  <AppText variant="bodySmall" color="textMuted">
                    {result.user.class}
                  </AppText>
                ) : null}
                <View style={styles.button}>
                  <Button
                    title={buttonTitle}
                    onPress={() => void handleAddFriend(result.user.id)}
                    disabled={result.relation !== "none"}
                    loading={isSending}
                  />
                </View>
              </View>
            ) : null}

            {showResult && result?.relation === "self" ? (
              <View style={styles.result}>
                <PlatformSymbol
                  ios="heart.fill"
                  android="favorite"
                  size={48}
                  tintColor={theme.accent}
                />
                <AppText variant="heading3" style={[styles.centred, styles.name]}>
                  Tämä on sinun koodisi!
                </AppText>
              </View>
            ) : null}
          </View>
        )}

        {activeTab === "requests" && (
          <FlatList
            data={isLoadingRequests || requestsFailed ? [] : requesters}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.requestsContent}
            ListEmptyComponent={
              isLoadingRequests ? (
                <StateView loading />
              ) : requestsFailed ? (
                <StateView
                  icon="cloud-off"
                  message="Kaveripyyntöjen lataus epäonnistui."
                  actionLabel="Yritä uudelleen"
                  onAction={() => void loadRequests()}
                />
              ) : (
                <StateView
                  icon="group-add"
                  message={"Ei kaveripyyntöjä.\nJaa koodisi kavereillesi."}
                />
              )
            }
            renderItem={({ item }) => {
              const name = item.name || "Tuntematon";
              const busy = pendingId !== null;
              return (
                <Row>
                  <View style={styles.requestInfo}>
                    <AppText variant="rowTitle" numberOfLines={1}>
                      {name}
                    </AppText>
                    <AppText variant="meta" color="textMuted">
                      {item.class || "Luokka ei tiedossa"}
                    </AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Hyväksy pyyntö: ${name}`}
                    accessibilityState={{ disabled: busy }}
                    disabled={busy}
                    hitSlop={6}
                    onPress={() => void handleAnswerRequest(item.id, true)}
                    style={({ pressed }) => [
                      styles.answerButton,
                      { backgroundColor: theme.accentTint },
                      (pressed || pendingId === item.id) && styles.pressed,
                    ]}
                  >
                    <PlatformSymbol
                      ios="checkmark"
                      android="check"
                      size={20}
                      tintColor={theme.accent}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Hylkää pyyntö: ${name}`}
                    accessibilityState={{ disabled: busy }}
                    disabled={busy}
                    hitSlop={6}
                    onPress={() => void handleAnswerRequest(item.id, false)}
                    style={({ pressed }) => [
                      styles.answerButton,
                      { backgroundColor: theme.dangerTint },
                      (pressed || pendingId === item.id) && styles.pressed,
                    ]}
                  >
                    <PlatformSymbol
                      ios="xmark"
                      android="close"
                      size={20}
                      tintColor={theme.danger}
                    />
                  </Pressable>
                </Row>
              );
            }}
          />
        )}
      </KeyboardAvoidingView>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    flex: 1,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  centred: { textAlign: "center" },
  subtitle: { marginTop: 8, marginBottom: 32 },
  input: {
    width: "50%",
    height: 56,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: 16,
    marginBottom: 8,
    fontSize: 24,
    ...fonts.medium,
    textAlign: "center",
    letterSpacing: 3,
  },
  result: { alignItems: "center", alignSelf: "stretch", padding: 16 },
  name: { marginTop: 12 },
  // Button stretches to its parent; the result column is centred, so give
  // it a width of its own rather than letting it shrink to its label.
  button: { width: 220, marginTop: 24 },
  requestsContent: { flexGrow: 1 },
  requestInfo: { flex: 1 },
  answerButton: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },
});

export default AddFriendScreen;
