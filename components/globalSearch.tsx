import { useFonts } from "expo-font";
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { useFocusEffect } from "expo-router";
import { useHits, useSearchBox } from "react-instantsearch-core";
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  FlatList,
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassSurface } from "@/components/map/GlassSurface";
import { nativeListColors } from "@/components/sheets/sheetTheme";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import { Pressable, useTheme } from "@/components/ui";
import { fonts } from "@/constants/typography";
import { getReadableLabelColor } from "@/lib/color";
import { friendPlaceLabel } from "@/lib/friendPresenceCore";
import type { PlacedFriend } from "@/lib/friendsHandler";

/** The search field's height; the map lines its recenter button up to it. */
export const SEARCH_HEIGHT = 48;
/** The accessory — the recenter button — and the 12pt gap before it. */
const ACCESSORY_SLOT = SEARCH_HEIGHT + 12;
/** The results panel's corners: rounder than a card, to sit under the capsule. */
const RESULTS_RADIUS = 22;
/** At most this many friends, so they never push every room out of the list. */
const MAX_FRIEND_RESULTS = 5;

interface GlobalSearchProps {
  /** Your friends, found by name in the same field as the rooms. */
  friends: PlacedFriend[];
  /** The time the friends' ages are counted from. */
  now: Date;
  onFocus?: () => void;
  onBlur?: () => void;
  onRoomSelect: (roomId: string) => void;
  onFriendSelect: (friend: PlacedFriend) => void;
  /**
   * A control beside the field — the map's recenter button — told whether
   * it is showing, so glass in it can hide itself natively (see
   * `GlassSurface`). It is hidden while the field is in use.
   */
  accessory?: (visible: boolean) => React.ReactNode;
}

export interface GlobalSearchMethods {
  focus: () => void;
}

type Result =
  | { kind: "friend"; key: string; friend: PlacedFriend }
  | { kind: "room"; key: string; hit: any };

/** The map's one search field: rooms by number or name, and friends by name. */
const GlobalSearch = forwardRef(function GlobalSearch(
  props: GlobalSearchProps,
  ref: React.Ref<GlobalSearchMethods>
) {
  const isDark = useColorScheme() === "dark";
  const theme = useTheme();
  const list = nativeListColors(isDark);
  const { top } = useSafeAreaInsets();
  const [fontsLoaded] = useFonts({
    "Figtree-Regular": require("../assets/fonts/Figtree-Regular.ttf"),
    "Figtree-Medium": require("../assets/fonts/Figtree-Medium.ttf"),
    "Figtree-SemiBold": require("../assets/fonts/Figtree-SemiBold.ttf"),
    "Figtree-Bold": require("../assets/fonts/Figtree-Bold.ttf"),
  });

  const { query, refine } = useSearchBox({});
  const { hits } = useHits();
  const [isFocused, setIsFocused] = useState(false);
  const [searchQuery, setSearchQuery] = useState(query);

  const searchResultsHeight = useRef(new Animated.Value(0)).current;
  // The accessory's slot — the button and the gap before it. It closes
  // while the field has focus, so the field widens into that space rather
  // than into the button.
  const controlsWidth = useRef(new Animated.Value(ACCESSORY_SLOT)).current;
  const [accessoryVisible, setAccessoryVisible] = useState(true);
  const inputRef = useRef<TextInput>(null);

  useImperativeHandle(ref, () => ({
    focus: () => {
      inputRef.current?.focus();
    },
  }));

  const results = useMemo<Result[]>(() => {
    const needle = searchQuery.trim().toLocaleLowerCase("fi-FI");
    if (!needle) return [];
    return [
      ...props.friends
        .filter((friend) => friend.name.toLocaleLowerCase("fi-FI").includes(needle))
        .slice(0, MAX_FRIEND_RESULTS)
        .map((friend): Result => ({ kind: "friend", key: `friend-${friend.id}`, friend })),
      ...hits.map((hit): Result => ({ kind: "room", key: hit.objectID, hit })),
    ];
  }, [hits, props.friends, searchQuery]);

  // Animate search results container when hits or query changes
  useEffect(() => {
    // Animate the results container height based on whether we have hits or not
    if ((results.length > 0 || searchQuery.length > 0) && isFocused) {
      Animated.timing(searchResultsHeight, {
        toValue: 1,
        duration: 200,
        useNativeDriver: false,
      }).start();
    } else {
      Animated.timing(searchResultsHeight, {
        toValue: 0,
        duration: 200,
        useNativeDriver: false,
      }).start();
    }
  }, [results, searchQuery, isFocused, searchResultsHeight]);

  const handleSearchChange = (text: string) => {
    setSearchQuery(text);
    refine(text);
  };

  const handleFocus = () => {
    setIsFocused(true);
    setAccessoryVisible(false);
    Animated.parallel([
      Animated.timing(controlsWidth, {
        toValue: 0,
        duration: 200,
        useNativeDriver: false,
      }),
    ]).start();

    if (props.onFocus) {
      props.onFocus();
    }
  };

  // The query is passed in after a pick, as the state still holds the old one
  // then. With the keyboard already gone, no later event would close the field.
  const handleBlur = (query = searchQuery) => {
    if (query.length === 0) {
      setAccessoryVisible(true);
      Animated.parallel([
        Animated.timing(controlsWidth, {
          toValue: ACCESSORY_SLOT,
          duration: 200,
          useNativeDriver: false,
        }),
        Animated.timing(searchResultsHeight, {
          toValue: 0,
          duration: 200,
          useNativeDriver: false,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setIsFocused(false);
          props.onBlur?.();
        }
      });
    } else {
      props.onBlur?.();
    }
  };

  // Behind a ref, as `handleBlur` is a new function on every render and the
  // back handler below should not be put up again each time.
  const closeRef = useRef(handleBlur);
  useEffect(() => {
    closeRef.current = handleBlur;
  });

  const dismissKeyboard = () => {
    Keyboard.dismiss();
  };
  const handleResultPress = (result: Result) => {
    // Close the search
    setSearchQuery("");
    handleBlur("");
    dismissKeyboard();
    if (result.kind === "friend") props.onFriendSelect(result.friend);
    else props.onRoomSelect(result.hit.id);
  };

  // Android's first back press only puts the keyboard away, and with a word
  // still in the field its results stay up. The next one clears the search,
  // rather than leaving the map with it open.
  const searching = isFocused || searchQuery.length > 0;
  useFocusEffect(
    useCallback(() => {
      if (!searching) return;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        setSearchQuery("");
        refine("");
        closeRef.current("");
        Keyboard.dismiss();
        return true;
      });
      return () => subscription.remove();
    }, [refine, searching]),
  );

  // Algolia wraps matches in <mark>; the rows show plain text.
  const plain = (value?: string) => (value ?? "").replace(/<\/?mark>/g, "");

  // One result as a native list row, matching the friends list in the
  // sheet: the room number as the title, and its name and description as
  // one secondary line beneath.
  const renderSearchResult = ({ item }: { item: Result }) => {
    if (item.kind === "friend") {
      const { friend } = item;
      const place = friendPlaceLabel(friend.place, props.now);
      const colour = friend.color || theme.accent;
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${friend.name}, ${place}`}
          style={({ pressed }) => [
            styles.resultRow,
            pressed && { backgroundColor: list.highlight },
          ]}
          onPress={() => handleResultPress(item)}
        >
          <View style={[styles.face, { backgroundColor: colour }]}>
            <Text style={[styles.initial, { color: getReadableLabelColor(colour) }]}>
              {friend.name.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.resultText}>
            <Text style={[styles.resultTitle, { color: list.label }]} numberOfLines={1}>
              {friend.name}
            </Text>
            <Text
              style={[styles.resultSubtitle, { color: list.secondaryLabel }]}
              numberOfLines={1}
            >
              {place}
            </Text>
          </View>
        </Pressable>
      );
    }

    const { hit } = item;
    const highlight = hit._highlightResult ?? {};
    const title = plain(highlight.room_number?.value) || hit.title || "";
    const subtitle = [
      plain(highlight.title?.value),
      plain(highlight.description?.value),
      typeof hit.floor === "number" ? `${hit.floor}. kerros` : "",
    ]
      .filter((part) => part && part !== title)
      .join(" · ");

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, subtitle].filter(Boolean).join(", ")}
        style={({ pressed }) => [
          styles.resultRow,
          pressed && { backgroundColor: list.highlight },
        ]}
        onPress={() => handleResultPress(item)}
      >
        <View style={styles.resultText}>
          <Text style={[styles.resultTitle, { color: list.label }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.resultSubtitle, { color: list.secondaryLabel }]}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  };

  useEffect(() => {
    const keyboardDidHideListener = Keyboard.addListener(
      "keyboardDidHide",
      () => {
        setTimeout(() => {
          if (isFocused) {
            handleBlur();
          }
        }, 10);
      }
    );

    return () => {
      keyboardDidHideListener.remove();
    };
  }, [isFocused, searchQuery]);

  if (!fontsLoaded) {
    return <ActivityIndicator />;
  }

  return (
    <>
      {/* Tapping away from the field dismisses the keyboard. This only exists
          while the field has focus — as a permanent wrapper around the
          controls it swallowed every map gesture inside the row's bounding
          box, which is as tall as the whole floor column. */}
      {isFocused && (
        <TouchableWithoutFeedback onPress={dismissKeyboard} accessible={false}>
          <View style={styles.keyboardDismissArea} />
        </TouchableWithoutFeedback>
      )}
      {/* box-none: the row is a full-width transparent band, so it must never
          be a touch target itself — only the field and the floor buttons
          inside it are. Everything else here is map. */}
      <View
        style={[styles.container, { top: top }]}
        pointerEvents="box-none"
      >
        <Animated.View
          style={styles.searchSlot}
        >
          {/* A glass capsule in the system font, as the search field in
              Apple Maps is, with the native clear button while there is
              something to clear. */}
          <GlassSurface radius={SEARCH_HEIGHT / 2} style={styles.searchField}>
            <PlatformSymbol
              ios="magnifyingglass"
              android="search"
              size={17}
              weight="medium"
              tintColor={theme.textMuted}
            />
            <TextInput
              style={[styles.textInput, { color: theme.text }]}
              placeholder="Hae tiloja ja kavereita"
              placeholderTextColor={theme.textMuted}
              selectionColor={theme.accent}
              value={searchQuery}
              onChangeText={handleSearchChange}
              onFocus={handleFocus}
              onBlur={() => handleBlur()}
              returnKeyType="search"
              clearButtonMode="never"
              ref={inputRef}
            />
            {searchQuery.length > 0 && (
              <Pressable
                onPress={() => handleSearchChange("")}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Tyhjennä haku"
              >
                <PlatformSymbol
                  ios="xmark.circle.fill"
                  android="cancel"
                  size={17}
                  tintColor={theme.textFaint}
                />
              </Pressable>
            )}
          </GlassSurface>
        </Animated.View>

        {props.accessory ? (
          <Animated.View
            style={[
              styles.accessorySlot,
              // No opacity here: fading an ancestor of glass stops it drawing.
              { width: controlsWidth },
            ]}
          >
            {/* Slides right by as much as the slot has narrowed, so it
                always sits a gap clear of the widening field and needs no
                clipping — which would cut off the glass, since interactive
                Liquid Glass swells past its bounds under a touch. */}
            <Animated.View
              style={{
                transform: [
                  {
                    translateX: controlsWidth.interpolate({
                      inputRange: [0, ACCESSORY_SLOT],
                      outputRange: [ACCESSORY_SLOT, 0],
                    }),
                  },
                ],
              }}
            >
              {props.accessory(accessoryVisible)}
            </Animated.View>
          </Animated.View>
        ) : null}

        {(isFocused || searchQuery.length > 0) && (
          <Animated.View
            style={[
              styles.resultsSlot,
              // A slide only — fading an ancestor of glass stops it drawing.
              {
                transform: [
                  {
                    translateY: searchResultsHeight.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-10, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            {/* The same glass as the field above it, so the two read as
                one control rather than a field and a pop-up. */}
            <GlassSurface radius={RESULTS_RADIUS} style={styles.resultsPanel}>
              {results.length > 0 ? (
                <FlatList
                  data={results}
                  renderItem={renderSearchResult}
                  keyExtractor={(item) => item.key}
                  keyboardShouldPersistTaps="handled"
                  ItemSeparatorComponent={() => (
                    <View
                      style={[
                        styles.resultSeparator,
                        { backgroundColor: list.separator },
                      ]}
                    />
                  )}
                />
              ) : (
                // Plain small text, centred — a note about the field, not a
                // second field: no glyph, and shorter than the capsule.
                <View style={styles.hint}>
                  <Text
                    style={[styles.hintText, { color: list.secondaryLabel }]}
                    numberOfLines={2}
                  >
                    {searchQuery
                      ? `Ei tuloksia haulle ”${searchQuery}”`
                      : "Hae tilaa numerolla tai nimellä, tai kaveria nimellä"}
                  </Text>
                </View>
              )}
            </GlassSurface>
          </Animated.View>
        )}
      </View>
    </>
  );
});

export default React.memo(GlobalSearch);

const styles = StyleSheet.create({
  // Results as a native list, sized as the friends list rows are.
  resultsSlot: {
    position: "absolute",
    top: SEARCH_HEIGHT + 8,
    left: 10,
    right: 10,
  },
  resultsPanel: { maxHeight: 320, overflow: "hidden" },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  resultText: { flex: 1 },
  face: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  initial: { ...fonts.semiBold, fontSize: 15 },
  // Type set through `fonts`, so it follows `IOS_TYPEFACE` with the rest of the app.
  resultTitle: { ...fonts.regular, fontSize: 17 },
  resultSubtitle: { ...fonts.regular, fontSize: 14, marginTop: 2 },
  resultSeparator: {
    height: StyleSheet.hairlineWidth,
    // Under the text, as UIKit insets a separator to the content.
    marginLeft: 14,
  },
  hint: { paddingHorizontal: 16, paddingVertical: 10 },
  hintText: { ...fonts.regular, fontSize: 13, textAlign: "center" },
  keyboardDismissArea: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  container: {
    position: "absolute",
    width: "100%",
    paddingHorizontal: 10,
    zIndex: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start", // Changed from "center" to "flex-start" to align at top
  },
  searchSlot: { flex: 1 },
  // Pinned to the right edge; never clipped (see the slide in the JSX).
  accessorySlot: { alignItems: "flex-end" },
  searchField: {
    height: SEARCH_HEIGHT,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  // Type set through `fonts`, so it follows `IOS_TYPEFACE` with the rest of the app.
  textInput: {
    ...fonts.regular,
    flex: 1,
    fontSize: 17,
    paddingVertical: 0,
  },
});
