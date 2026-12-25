import { askForBackgroundLocation } from "@/components/friends/BackgroundLocationPrompt";
import { PlaceDisc } from "@/components/map/MapSheetCards";
import { nativeListColors, sheetPalette } from "@/components/sheets/sheetTheme";
import { Pressable, useTheme } from "@/components/ui";
import { fonts } from "@/constants/typography";
import {
  onBackgroundLocationAnswered,
  shareFriendCode,
  shareLocationWithFriends,
  shouldAskForBackgroundLocation,
} from "@/lib/friendSharing";
import { reportHandledError } from "@/lib/sentry";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState, type ComponentProps } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

/**
 * What the friends list says to someone with no friends yet. The map is only
 * worth opening once a friend is on it, so this asks for the one thing that
 * gets there: sending your code to somebody.
 */
export function InviteFriendsCard({ code }: { code: string | null }) {
  const theme = useTheme();
  const list = nativeListColors(theme.isDark);

  const invite = () => {
    if (code) void shareFriendCode(code).catch(() => undefined);
  };

  return (
    <View style={[styles.card, { backgroundColor: sheetPalette(theme.isDark).card }]}>
      <View style={styles.row}>
        <PlaceDisc
          glyph={{ ios: "person.2.fill", android: "group" }}
          fill={theme.accent}
          tint={theme.map.pinRing}
        />
        <View style={styles.flex}>
          <Text style={[styles.title, { color: list.label }]}>Kutsu kaveri kartalle</Text>
          <Text style={[styles.detail, { color: list.secondaryLabel }]}>
            Näet kaverisi kartalla, kun hän jakaa sijaintinsa sinulle.
          </Text>
        </View>
      </View>
      {code ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Jaa kaverikoodisi"
          onPress={invite}
          style={({ pressed }) => [
            styles.inviteButton,
            { backgroundColor: theme.accent },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.inviteText, { color: theme.map.pinRing }]}>
            Jaa kaverikoodi {code}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Tells someone who is not sharing that the map only works one way for them.
 * The switch is buried in settings, and nothing else said it was off.
 */
export function NotSharingRow({ onShared }: { onShared: () => void }) {
  const [busy, setBusy] = useState(false);

  const share = async () => {
    setBusy(true);
    try {
      const positioned = await shareLocationWithFriends();
      onShared();
      if (!positioned) {
        Alert.alert(
          "Jakaminen on päällä",
          "Sijaintiasi ei saada vielä. Tarkista, että Bluetooth on päällä ja että OtaMapsilla on lupa käyttää sitä.",
        );
      }
    } catch (error) {
      reportHandledError(error, { area: "friends", operation: "share_location_from_map" });
      Alert.alert("Jakaminen ei onnistunut", "Tarkista yhteys ja yritä uudelleen.");
    } finally {
      setBusy(false);
    }
  };

  // Asked in full first: one tap in a list is not enough to start showing
  // people where you are.
  const confirm = () =>
    Alert.alert(
      "Näytetäänkö sijaintisi kavereille?",
      "Vain hyväksymäsi kaverit näkevät, missä olet koulussa. Voit lopettaa jakamisen asetuksista milloin vain.",
      [
        { text: "Peruuta", style: "cancel" },
        { text: "Jaa sijainti", onPress: () => void share() },
      ],
    );

  return (
    <PromptRow
      glyph={{ ios: "location.slash.fill", android: "location_off" }}
      text="Kaverit eivät näe sinua"
      action="Jaa"
      accessibilityLabel="Jaa sijaintisi kavereille"
      busy={busy}
      onPress={confirm}
    />
  );
}

/**
 * Tells someone who shares their place that friends see it only while the app
 * is open. It is off by default, and nobody had noticed that it was: on the
 * map friends simply stood still. Nothing once answered, whichever way.
 */
export function BackgroundLocationRow() {
  const [asking, setAsking] = useState(false);

  useEffect(() => onBackgroundLocationAnswered(() => setAsking(false)), []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      shouldAskForBackgroundLocation()
        .then((ask) => {
          if (active) setAsking(ask);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  if (!asking) return null;
  return (
    <PromptRow
      glyph={{ ios: "location.fill", android: "my_location" }}
      text="Sijaintisi päivittyy vain, kun OtaMaps on auki"
      action="Muuta"
      accessibilityLabel="Päivitä sijaintisi myös taustalla"
      onPress={askForBackgroundLocation}
    />
  );
}

function PromptRow({
  glyph,
  text,
  action,
  accessibilityLabel,
  busy = false,
  onPress,
}: {
  glyph: ComponentProps<typeof PlaceDisc>["glyph"];
  text: string;
  action: string;
  accessibilityLabel: string;
  busy?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const list = nativeListColors(theme.isDark);
  return (
    <View style={[styles.card, styles.row, { backgroundColor: sheetPalette(theme.isDark).card }]}>
      <PlaceDisc
        glyph={glyph}
        fill={theme.map.placeLift}
        tint={theme.map.pinRing}
        size={36}
      />
      <Text style={[styles.title, styles.flex, { color: list.label }]}>{text}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        disabled={busy}
        hitSlop={8}
        onPress={onPress}
        style={({ pressed }) => [
          styles.shareButton,
          { backgroundColor: theme.accentTint },
          (pressed || busy) && styles.pressed,
        ]}
      >
        <Text style={[styles.shareText, { color: theme.accent }]}>{action}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 16,
    borderCurve: "continuous",
    padding: 14,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  flex: { flex: 1 },
  title: { ...fonts.regular, fontSize: 17 },
  detail: { ...fonts.regular, fontSize: 14, marginTop: 2 },
  inviteButton: {
    marginTop: 12,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  inviteText: { ...fonts.semiBold, fontSize: 17 },
  shareButton: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18 },
  shareText: { ...fonts.semiBold, fontSize: 15 },
  pressed: { opacity: 0.6 },
});
