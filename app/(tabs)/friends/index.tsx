import FriendProfileSheetContent from "@/components/friends/FriendProfileSheetContent";
import FriendItem, { FRIEND_ROW_SEPARATOR_INSET } from "@/components/friendItem";
import { BackgroundLocationRow, InviteFriendsCard, NotSharingRow } from "@/components/map/FriendPrompts";
import { OfflineNotice } from "@/components/OfflineNotice";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import FriendModalSheet, { type FriendModalSheetRef } from "@/components/sheets/friendModalSheet";
import { AppText, BarRowTitle, Pressable, Row, RowIcon, StateView, Surface, useNativeHeader, useTheme } from "@/components/ui";
import { colors, radii, tint } from "@/constants/theme";
import { fonts } from "@/constants/typography";
import { comparePlaced, friendPlace } from "@/lib/friendPresenceCore";
import {
  type Friend,
  getFriends,
  getRequests,
  handleBlockFriend,
  handleRemoveFriend,
  type PlacedFriend,
  reportFriend,
} from "@/lib/friendsHandler";
import { getUser } from "@/lib/getUserHandle";
import { isTransientNetworkError } from "@/lib/networkErrors";
import { useRoomStore } from "@/lib/roomService";
import { reportHandledError } from "@/lib/sentry";
import { getUserPreferences } from "@/lib/userPreferences";
import { fetchOwnProfile } from "@/lib/userProfile";
import { useWhileVisible } from "@/lib/useWhileVisible";
import { router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, Platform, RefreshControl, StyleSheet, View } from "react-native";

/** As often as the map asks, so the two never disagree for long. */
const REFRESH_MS = 30_000;

const openProfile = () => router.push("/me");
const openAdd = () => router.push("/friends/add");
const openRequests = () => router.push({ pathname: "/friends/add", params: { tab: "requests" } });

/**
 * The Kaverit tab: every friend and where they are, whoever is easiest to
 * find first. The same rows and the same sheet as on the map, and the place
 * worked out by the same rule. Your own profile is a button in its bar.
 */
export default function FriendsScreen() {
  const theme = useTheme();
  const [friends, setFriends] = useState<Friend[]>([]);
  const [requestCount, setRequestCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [code, setCode] = useState<string | null>(null);
  // `null` until known, when nothing is said about either.
  const [sharing, setSharing] = useState<{ location: boolean; schedule: boolean } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const sheet = useRef<FriendModalSheetRef>(null);
  // One report for a run of failures, not one for each half minute of it.
  const failing = useRef(false);

  const { rooms, fetchRooms } = useRoomStore();

  const load = useCallback(async () => {
    setNow(new Date());
    // Offline this rejects, and the count on screen is kept.
    void getRequests()
      .then((requests) => setRequestCount(requests.length))
      .catch(() => undefined);
    try {
      setFriends(await getFriends(true));
      setFailed(false);
      failing.current = false;
    } catch (error) {
      setFailed(true);
      if (!failing.current && !isTransientNetworkError(error)) {
        reportHandledError(error, { area: "friends", operation: "load_friends_tab" });
      }
      failing.current = true;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useWhileVisible(
    useCallback(() => {
      void load();
      const timer = setInterval(() => void load(), REFRESH_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void fetchRooms();
      void (async () => {
        const user = await getUser();
        if (!user) return;
        const [profile, preferences] = await Promise.all([
          fetchOwnProfile(user.id).catch(() => null),
          getUserPreferences().catch(() => null),
        ]);
        if (!active) return;
        setCode(profile?.code ?? null);
        setSharing(
          preferences && {
            location: preferences.friend_location_enabled,
            schedule: preferences.schedule_sharing_enabled,
          },
        );
      })();
      return () => {
        active = false;
      };
    }, [fetchRooms]),
  );

  const placed = useMemo(
    () =>
      friends
        .map((friend): PlacedFriend => ({ ...friend, place: friendPlace(friend, rooms, now) }))
        .sort(comparePlaced),
    [friends, rooms, now],
  );
  const open = placed.find((friend) => friend.id === openId) ?? null;

  const baseHeader = useNativeHeader({ title: "Kaverit", back: false, titleInBar: true });
  const header = useMemo(() => {
    const addLabel = requestCount > 0 ? `Lisää kaveri, ${requestCount} kaveripyyntöä` : "Lisää kaveri";
    if (Platform.OS === "ios") {
      return {
        ...baseHeader,
        unstable_headerRightItems: () => [
          {
            type: "button" as const,
            label: "",
            icon: { type: "sfSymbol" as const, name: "person.badge.plus" as const },
            tintColor: theme.text,
            onPress: openAdd,
            accessibilityLabel: addLabel,
          },
          {
            type: "button" as const,
            label: "",
            icon: { type: "sfSymbol" as const, name: "person.crop.circle" as const },
            tintColor: theme.text,
            onPress: openProfile,
            accessibilityLabel: "Oma profiili ja asetukset",
          },
        ],
      };
    }
    return {
      ...baseHeader,
      headerRight: () => (
        <View style={styles.androidActions}>
          <Pressable onPress={openAdd} accessibilityRole="button" accessibilityLabel={addLabel} hitSlop={8} inBar>
            <PlatformSymbol ios="person.badge.plus" android="person_add" size={24} tintColor={theme.text} />
          </Pressable>
          <Pressable
            onPress={openProfile}
            accessibilityRole="button"
            accessibilityLabel="Oma profiili ja asetukset"
            hitSlop={8}
            inBar
          >
            <PlatformSymbol ios="person.crop.circle" android="account_circle" size={24} tintColor={theme.text} />
          </Pressable>
        </View>
      ),
    };
  }, [baseHeader, requestCount, theme]);

  const retry = () => {
    setLoading(true);
    void load();
  };

  return (
    <>
      <Stack.Screen options={header} />
      <FlatList
        data={placed}
        keyExtractor={(friend) => friend.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={theme.accent}
          />
        }
        ListHeaderComponent={
          <>
            <BarRowTitle>Kaverit</BarRowTitle>
            <OfflineNotice />
            {requestCount > 0 ? (
              <View style={styles.requests}>
                <Surface>
                  <Row onPress={openRequests}>
                    <RowIcon ios="person.fill.badge.plus" android="person_add" color={tint.people} />
                    <AppText variant="body" style={styles.flex}>
                      Kaveripyynnöt
                    </AppText>
                    <View style={[styles.badge, { backgroundColor: theme.accent }]}>
                      <AppText variant="caption" style={styles.badgeText}>
                        {requestCount}
                      </AppText>
                    </View>
                  </Row>
                </Surface>
              </View>
            ) : null}
            {/* Only once there is somebody to be seen by. */}
            {sharing?.location === false && friends.length > 0 ? (
              <NotSharingRow onShared={() => setSharing((current) => current && { ...current, location: true })} />
            ) : null}
            {sharing?.location && friends.length > 0 ? <BackgroundLocationRow /> : null}
            {sharing?.schedule === false && friends.length > 0 ? (
              <View style={styles.requests}>
                <Surface>
                  {/* To the switch itself, which says what is shared and
                      with whom, rather than a yes taken here. */}
                  <Row onPress={() => router.push("/me/settings")}>
                    <RowIcon ios="calendar" android="calendar_today" color={tint.timetable} />
                    <View style={styles.flex}>
                      <AppText variant="body">Jaa lukujärjestyksesi</AppText>
                      <AppText variant="meta" color="textMuted">
                        Kaverit näkevät, milloin teillä on yhteinen tunti tai hyppytunti
                      </AppText>
                    </View>
                  </Row>
                </Surface>
              </View>
            ) : null}
          </>
        }
        renderItem={({ item }) => (
          <FriendItem
            friend={item}
            now={now}
            onPress={() => {
              setOpenId(item.id);
              sheet.current?.present();
            }}
          />
        )}
        ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: theme.border }]} />}
        ListEmptyComponent={
          loading ? (
            <StateView loading />
          ) : failed ? (
            <StateView
              icon="error-outline"
              message="Kavereiden lataus epäonnistui."
              actionLabel="Yritä uudelleen"
              onAction={retry}
            />
          ) : (
            <View style={styles.invite}>
              <InviteFriendsCard code={code} />
            </View>
          )
        }
      />
      <FriendModalSheet ref={sheet} onDismiss={() => setOpenId(null)} initialSnap="mid">
        <FriendProfileSheetContent
          friend={open}
          onClose={() => sheet.current?.close()}
          onShowOnMap={(id) => {
            sheet.current?.close();
            router.navigate({ pathname: "/map", params: { friend: id } });
          }}
          onRemove={async (id) => {
            await handleRemoveFriend(id);
            await load();
          }}
          onBlock={async (id) => {
            await handleBlockFriend(id);
            await load();
          }}
          onReport={reportFriend}
        />
      </FriendModalSheet>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 32 },
  flex: { flex: 1 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: FRIEND_ROW_SEPARATOR_INSET },
  // `Surface` brings a settings section's space above it, too much here.
  requests: { marginTop: -16, marginBottom: 12 },
  invite: { marginTop: 8 },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: colors.textOnDark, ...fonts.semiBold },
  androidActions: { flexDirection: "row", alignItems: "center", gap: 20 },
});
