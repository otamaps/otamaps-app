import { PlatformSymbol } from "@/components/PlatformSymbol";
import {
  AppText,
  Avatar,
  Pressable,
  Row,
  RowIcon,
  StateView,
  Surface,
  useNativeHeader,
  useTheme,
} from "@/components/ui";
import { FABLAB_VISIBLE } from "@/constants/features";
import { DEFAULT_USER_COLOR, radii, tint } from "@/constants/theme";
import {fonts } from "@/constants/typography";
import { formatClassLabel } from "@/lib/classLabel";
import { clearUserCache, getUser } from "@/lib/getUserHandle";
import { signOutGoogleAndSupabase } from "@/lib/googleAuth";
import { getUserPreferences } from "@/lib/userPreferences";
import { fetchOwnProfile, subscribeToOwnProfile } from "@/lib/userProfile";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";

type UserProfile = {
  id: string;
  name: string;
  class?: string;
  color: string;
  email?: string;
  code?: string;
  role?: "user" | "admin";
};

const copyToClipboard = async (value: string | undefined) => {
  if (!value) return;
  const Clipboard = await import("expo-clipboard");
  await Clipboard.setStringAsync(value);
};

/** A short neutral tag at the end of a row: "Yhdistetty", "Uusi!". */
function Badge({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: theme.border }]}>
      <AppText variant="caption" color="textSecondary">
        {label}
      </AppText>
    </View>
  );
}

/** Your own profile and everything behind it, opened from the Kaverit tab. */
export default function MeScreen() {
  const theme = useTheme();
  const header = useNativeHeader({
    title: "Minä",
    titleInBar: true,
    action: {
      icon: "pencil",
      androidIcon: "edit",
      accessibilityLabel: "Muokkaa profiilia",
      onPress: () => router.push("/me/edit"),
    },
  });
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDebugMode, setIsDebugMode] = useState(false);
  const [isWilmaProfile, setIsWilmaProfile] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showBackgroundNudge, setShowBackgroundNudge] = useState(false);
  const params = useLocalSearchParams();

  useEffect(() => {
    if (params.name || params.class || params.color) {
      setProfile((prev) => {
        if (!prev) return prev;
        const getString = (val: unknown, fallback: string): string =>
          typeof val === "string"
            ? val
            : Array.isArray(val)
              ? (val[0] ?? fallback)
              : fallback;
        return {
          ...prev,
          name: getString(params.name, prev.name),
          class: getString(params.class, prev.class ?? ""),
          color: getString(params.color, prev.color),
        };
      });
    }
  }, [params]);

  // One definition, called both on mount and on every focus. It used to be
  // written out twice, identically, in an effect and a focus effect.
  const loadProfile = useCallback(async () => {
    try {
      const user = await getUser();
      if (!user) throw new Error("No user found");

      const preferences = await getUserPreferences({ forceRefresh: true });
      setIsWilmaProfile(preferences.profile_source === "wilma");
      setShowBackgroundNudge(!preferences.background_tracking_enabled);

      const fromAuth: UserProfile = {
        id: user.id,
        name:
          user.user_metadata?.full_name ||
          user.email?.split("@")[0] ||
          "Käyttäjä",
        class: user.user_metadata?.class || "",
        color: user.user_metadata?.color || DEFAULT_USER_COLOR,
        email: user.email,
      };

      // A failed read still shows the auth metadata rather than nothing.
      const data = await fetchOwnProfile(user.id).catch((caught) => {
        console.error("Error fetching profile row:", caught);
        return null;
      });

      if (data) {
        setIsAdmin(data.role === "admin");
        setProfile({
          ...fromAuth,
          name: data.name || fromAuth.name,
          class: data.class || fromAuth.class,
          color: data.color || fromAuth.color,
          code: data.code ?? undefined,
          role: data.role ?? undefined,
        });
      } else {
        setProfile(fromAuth);
      }
    } catch (caught) {
      console.error("Error fetching profile:", caught);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();

    // The user is resolved first so the subscription can be filtered to this
    // user's own row; see `subscribeToOwnProfile` for why that matters.
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    void getUser().then((user) => {
      if (!user || cancelled) return;
      unsubscribe = subscribeToOwnProfile(user.id, (row) => {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                name: row.name || prev.name,
                class: row.class || prev.class,
                color: row.color || prev.color,
                code: row.code ?? prev.code,
                role: row.role ?? prev.role,
              }
            : prev,
        );
        if (typeof row.role === "string") {
          setIsAdmin(row.role === "admin");
        }
      });
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [loadProfile]);

  useFocusEffect(
    useCallback(() => {
      void AsyncStorage.getItem("isDebugMode").then((value) =>
        setIsDebugMode(value === "true"),
      );
      void loadProfile();
    }, [loadProfile]),
  );

  const copyFriendCode = async () => {
    try {
      await copyToClipboard(profile?.code);
      Alert.alert("Kopioitu!", "Ystäväkoodi kopioitu!");
    } catch {
      Alert.alert(
        "Ei onnistunut",
        "Leikepöydän käyttö ei ole saatavilla tässä versiossa.",
      );
    }
  };

  const signOut = () => {
    signOutGoogleAndSupabase()
      .catch((caught) => console.error("Sign-out failed:", caught))
      .finally(() => {
        clearUserCache();
        // Everything over the tabs is closed first, then the tabs are
        // replaced, not pushed over: otherwise Android's back button or an
        // iOS back swipe would return a signed-out user to the old profile.
        if (router.canDismiss()) router.dismissAll();
        router.replace("/");
      });
  };

  const name = profile?.name?.trim() || "Käyttäjä";
  const firstNames = name.split(/\s+/).slice(0, -1).join(" ");
  const surname = name.split(/\s+/).at(-1);
  const classLabel = formatClassLabel(profile?.class);

  return (
    <>
      <Stack.Screen options={header} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        {isLoading ? (
          <StateView loading />
        ) : (
          <>
            <View style={styles.identityHead}>
              <View style={styles.avatar}>
                <Avatar id={profile?.id} name={name} color={profile?.color} size={104} />
              </View>
              {/* The surname wraps as a whole, so a name too long for one line
                  breaks before it and never inside it. The class goes with it. */}
              <View
                style={styles.nameLine}
                accessible
                accessibilityRole="header"
                accessibilityLabel={[name, classLabel].filter(Boolean).join(", ")}
              >
                {firstNames ? <AppText variant="heading3">{firstNames}</AppText> : null}
                <AppText variant="heading3" style={styles.surname}>
                  {surname}
                  {classLabel ? (
                    <AppText variant="heading3" color="textMuted" style={styles.classLabel}>
                      {`\u2002\u2009${classLabel}`}
                    </AppText>
                  ) : null}
                </AppText>
              </View>
              {profile?.code ? (
                <Pressable
                  onPress={() => void copyFriendCode()}
                  rippleRadius={radii.pill}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={`Kopioi ystäväkoodi ${profile.code}`}
                  style={({ pressed }) => [styles.pill, { backgroundColor: theme.card }, pressed && styles.pressed]}
                >
                  <AppText variant="body" color="textMuted">
                    Ystäväkoodi
                  </AppText>
                  <AppText variant="rowTitle">{profile.code}</AppText>
                  <PlatformSymbol ios="doc.on.doc" android="content_copy" size={15} tintColor={theme.textMuted} />
                </Pressable>
              ) : null}
            </View>

            {showBackgroundNudge ? (
              <Surface>
                <Row onPress={() => router.push("/me/settings")}>
                  <RowIcon
                    ios="dot.radiowaves.left.and.right"
                    android="settings_input_antenna"
                    color={theme.accent}
                  />
                  <View style={styles.identity}>
                    <AppText variant="body" style={styles.rowLabel}>
                      Ota taustapaikannus käyttöön
                    </AppText>
                    <AppText variant="meta" color="textMuted">
                      Tunnista koulun majakoita myös silloin, kun OtaMaps ei
                      ole näkyvissä
                    </AppText>
                  </View>
                </Row>
              </Surface>
            ) : null}

            {isAdmin ? (
              <Surface title="Hallinta">
                <Row onPress={() => router.push("/me/admin/stats" as never)}>
                  <RowIcon ios="chart.bar" android="bar_chart" color={theme.accent} />
                  <AppText variant="body" style={styles.rowLabel}>
                    Käyttäjämäärät
                  </AppText>
                </Row>
                <Row onPress={() => router.push("/me/admin/queue")}>
                  <RowIcon
                    ios="checkmark.shield"
                    android="admin_panel_settings"
                    color={tint.queue}
                  />
                  <AppText variant="body" style={styles.rowLabel}>
                    Jonotilanteen hallinta
                  </AppText>
                </Row>
                <Row
                  onPress={() => router.push("/me/admin/lunch-shifts" as never)}
                >
                  <RowIcon
                    ios="fork.knife"
                    android="restaurant"
                    color={tint.lunch}
                  />
                  <AppText variant="body" style={styles.rowLabel}>
                    Ruokailuvuorojen hallinta
                  </AppText>
                </Row>
                <Row onPress={() => router.push("/me/admin/room-prints" as never)}>
                  <RowIcon
                    ios="dot.radiowaves.left.and.right"
                    android="settings_input_antenna"
                    color={theme.accent}
                  />
                  <AppText variant="body" style={styles.rowLabel}>
                    Huoneiden mittaus
                  </AppText>
                </Row>
              </Surface>
            ) : null}

            <Surface
              // title="Asetukset ja ohjeet"
            >
              <Row onPress={() => router.push("/me/wilma")}>
                <AppText variant="body" style={styles.rowLabel}>
                  {isWilmaProfile ? "Wilma-tili" : "Yhdistä Wilma-tili"}
                </AppText>
                <Badge label={isWilmaProfile ? "Yhdistetty" : "Yhdistä"} />
              </Row>
              {FABLAB_VISIBLE ? (
                <Row onPress={() => router.push("/me/fablab")}>
                  <AppText variant="body" style={styles.rowLabel}>
                    Fablab
                  </AppText>
                  <Badge label="Uusi!" />
                </Row>
              ) : null}
              <Row onPress={() => router.push("/me/settings")}>
                <AppText variant="body" style={styles.rowLabel}>
                  Asetukset
                </AppText>
              </Row>
              <Row onPress={() => router.push("/me/guide")}>
                <AppText variant="body" style={styles.rowLabel}>
                  Ohje
                </AppText>
              </Row>
              <Row onPress={() => router.push("/me/about")}>
                <AppText
                  variant="body"
                  style={{
                    ...styles.rowLabel,
                  }}
                >
                  Tietoja
                </AppText>
              </Row>
            </Surface>

            {isDebugMode ? (
              <Surface>
                <Row onPress={() => router.push("/(app)/debug2/ble")}>
                  <AppText variant="body" style={styles.rowLabel}>
                    Debug
                  </AppText>
                </Row>
              </Surface>
            ) : null}

            <Surface>
              <Row onPress={signOut} chevron={false}>
                <AppText variant="body" color="danger" style={styles.rowLabel}>
                  Kirjaudu ulos
                </AppText>
              </Row>
            </Surface>
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 32 },
  identityHead: { alignItems: "center", paddingHorizontal: 24, paddingTop: 8 },
  avatar: { marginBottom: 14 },
  nameLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "baseline",
    columnGap: 6,
  },
  surname: { textAlign: "center" },
  classLabel: { ...fonts.regular, fontSize: 17 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 40,
    marginTop: 16,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
  },
  pressed: { opacity: 0.6 },
  identity: { flex: 1 },
  rowLabel: { flex: 1, fontSize: 15, ...fonts.medium },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
});
