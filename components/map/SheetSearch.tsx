import { GlassSurface, HAS_LIQUID_GLASS } from "@/components/map/GlassSurface";
import { PlaceDisc } from "@/components/map/MapSheetCards";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import { nativeListColors, sheetPalette } from "@/components/sheets/sheetTheme";
import { useTheme, type Palette } from "@/components/ui";
import { fonts } from "@/constants/typography";
import { getReadableLabelColor } from "@/lib/color";
import { friendPlaceLabel } from "@/lib/friendPresenceCore";
import type { PlacedFriend } from "@/lib/friendsHandler";
import {
  finnishTime,
  roomDisplayName,
  roomKindLine,
  roomsForShortcut,
  type LessonPick,
  type PlaceShortcut,
  type SheetRoom,
} from "@/lib/mapSheetCore";
import {
  BottomSheetFlatList,
  BottomSheetTextInput,
  type ScrollEventsHandlersHookType,
} from "@gorhom/bottom-sheet";
import React, { useMemo, useRef, useState, type ComponentProps } from "react";
import { useHits, useSearchBox } from "react-instantsearch-core";
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

type Glyph = {
  ios: ComponentProps<typeof PlatformSymbol>["ios"];
  android: ComponentProps<typeof PlatformSymbol>["android"];
};

type Shortcut = {
  key: PlaceShortcut;
  label: string;
  glyph: Glyph;
  colours: (theme: Palette) => { fill: string; tint: string };
};

/** The places people look for most, one tap away under "Etsi koulusta". */
const SHORTCUTS: Shortcut[] = [
  {
    key: "wc",
    label: "WC",
    glyph: { ios: "figure.dress.line.vertical.figure", android: "wc" },
    colours: (t) => ({ fill: t.map.wc, tint: t.map.placeWc }),
  },
  {
    key: "food",
    label: "Ruokala",
    glyph: { ios: "fork.knife", android: "restaurant" },
    colours: (t) => ({ fill: t.map.food, tint: t.map.placeFood }),
  },
  {
    key: "library",
    label: "Kirjasto",
    glyph: { ios: "books.vertical.fill", android: "local_library" },
    colours: (t) => ({ fill: t.map.library, tint: t.map.placeLibrary }),
  },
  {
    key: "opo",
    label: "Opo",
    glyph: { ios: "bubble.left.and.bubble.right.fill", android: "forum" },
    colours: (t) => ({ fill: t.map.office, tint: t.map.placeStaff }),
  },
  {
    key: "health",
    // A soft hyphen, so the long word breaks where Finnish breaks it.
    label: "Terveyden­hoitaja",
    glyph: { ios: "cross.case.fill", android: "medical_services" },
    colours: (t) => ({ fill: t.dangerTint, tint: t.map.placeHealth }),
  },
  {
    key: "office",
    label: "Kanslia",
    glyph: { ios: "person.text.rectangle.fill", android: "badge" },
    colours: (t) => ({ fill: t.map.office, tint: t.map.placeStaff }),
  },
  {
    key: "sport",
    label: "Liikuntasali",
    glyph: { ios: "basketball.fill", android: "sports_basketball" },
    colours: (t) => ({ fill: t.map.sport, tint: t.map.placeSport }),
  },
  {
    key: "lift",
    label: "Hissit",
    glyph: { ios: "arrow.up.arrow.down", android: "elevator" },
    colours: (t) => ({ fill: t.map.lift, tint: t.map.placeLift }),
  },
];

/** At most this many friends, so they never push every room out of the list. */
const MAX_FRIEND_RESULTS = 5;
/** Height of the search field, and of the button beside it. */
const FIELD_HEIGHT = 40;

type Row =
  | { kind: "title"; key: string; text: string }
  | { kind: "lesson"; key: string }
  | { kind: "shortcuts"; key: string }
  | { kind: "back"; key: string; label: string }
  | { kind: "room"; key: string; room: SheetRoom; icon: "recent" | "favourite" | "room"; first: boolean; last: boolean }
  | { kind: "friend"; key: string; friend: PlacedFriend; first: boolean; last: boolean }
  | { kind: "note"; key: string; text: string };

/** Marks the first and last of a run of rows, which round the card's corners. */
function grouped<T>(items: T[], make: (item: T, first: boolean, last: boolean) => Row): Row[] {
  return items.map((item, index) => make(item, index === 0, index === items.length - 1));
}

type Props = {
  rooms: SheetRoom[];
  friends: PlacedFriend[];
  /** The next lesson and the room it is in, for the first row of search. */
  lesson: { pick: LessonPick; room: SheetRoom | null } | null;
  /** The floor to list a shortcut's nearest rooms from. */
  nearFloor: number;
  recentRoomIds: string[];
  favouriteRoomIds: string[];
  active: boolean;
  onActiveChange: (active: boolean) => void;
  onRoomSelect: (roomId: string) => void;
  onFriendSelect: (friendId: string) => void;
  me: { name: string; color: string } | null;
  onMePress: () => void;
  scrollHandlers: ScrollEventsHandlersHookType;
  /** The sheet's own content, shown while nothing is being searched. */
  children: React.ReactNode;
};

/**
 * The map's one search, inside its sheet as Apple Maps has it: rooms and
 * friends by name, and before anything is typed, the next lesson, shortcuts
 * to the places people look for most, and the rooms opened lately.
 */
export function SheetSearch({
  rooms,
  friends,
  lesson,
  nearFloor,
  recentRoomIds,
  favouriteRoomIds,
  active,
  onActiveChange,
  onRoomSelect,
  onFriendSelect,
  me,
  onMePress,
  scrollHandlers,
  children,
}: Props) {
  const theme = useTheme();
  const list = nativeListColors(theme.isDark);
  const card = sheetPalette(theme.isDark).card;
  const { refine } = useSearchBox({});
  const { hits } = useHits();
  const [query, setQuery] = useState("");
  const [shortcut, setShortcut] = useState<Shortcut | null>(null);
  const inputRef = useRef<TextInput>(null);

  const roomsById = useMemo(
    () => new Map(rooms.map((room) => [room.id, room])),
    [rooms],
  );

  const setText = (text: string) => {
    setQuery(text);
    refine(text);
    if (text) setShortcut(null);
  };

  const close = () => {
    setText("");
    setShortcut(null);
    inputRef.current?.blur();
    Keyboard.dismiss();
    onActiveChange(false);
  };

  const pickRoom = (roomId: string) => {
    close();
    onRoomSelect(roomId);
  };

  const pickShortcut = (next: Shortcut) => {
    const matches = roomsForShortcut(rooms, next.key, nearFloor);
    // One room is the answer itself; a list would only be one more tap.
    if (matches.length === 1) {
      pickRoom(matches[0].id);
      return;
    }
    Keyboard.dismiss();
    setShortcut(next);
  };

  const rows = useMemo<Row[]>(() => {
    const needle = query.trim();
    if (needle) {
      const roomRows = grouped(
        hits
          .map((hit: any) =>
            roomsById.get(hit.id) ?? {
              id: hit.id,
              room_number: hit.room_number ?? null,
              title: hit.title ?? null,
              floor: typeof hit.floor === "number" ? hit.floor : null,
            },
          )
          .filter((room) => room.id),
        (room, first, last): Row => ({
          kind: "room",
          key: `hit-${room.id}`,
          room,
          icon: "room",
          first,
          last,
        }),
      );
      const lower = needle.toLocaleLowerCase("fi-FI");
      const friendRows = grouped(
        friends
          .filter((friend) => friend.name.toLocaleLowerCase("fi-FI").includes(lower))
          .slice(0, MAX_FRIEND_RESULTS),
        (friend, first, last): Row => ({
          kind: "friend",
          key: `friend-${friend.id}`,
          friend,
          first,
          last,
        }),
      );
      if (!roomRows.length && !friendRows.length) {
        return [{ kind: "note", key: "none", text: `Ei tuloksia haulle ”${needle}”` }];
      }
      return [
        ...(roomRows.length ? [{ kind: "title", key: "t-rooms", text: "Tilat" } as Row, ...roomRows] : []),
        ...(friendRows.length
          ? [{ kind: "title", key: "t-friends", text: "Kaverit" } as Row, ...friendRows]
          : []),
      ];
    }

    if (shortcut) {
      const matches = roomsForShortcut(rooms, shortcut.key, nearFloor);
      return [
        { kind: "back", key: "back", label: shortcut.label.replace("­", "") },
        ...(matches.length
          ? grouped(matches, (room, first, last): Row => ({
              kind: "room",
              key: `sc-${room.id}`,
              room,
              icon: "room",
              first,
              last,
            }))
          : [{ kind: "note", key: "none", text: "Tiloja ei löytynyt." } as Row]),
      ];
    }

    const resolve = (ids: string[]) =>
      ids
        .map((id) => roomsById.get(id))
        .filter((room): room is SheetRoom => Boolean(room));
    const favourites = resolve(favouriteRoomIds);
    // A starred room is listed once, under its star.
    const recent = resolve(recentRoomIds.filter((id) => !favouriteRoomIds.includes(id)));
    return [
      ...(lesson
        ? [
            { kind: "title", key: "t-lesson", text: lesson.pick.when === "now" ? "Nyt" : "Seuraavaksi" } as Row,
            { kind: "lesson", key: "lesson" } as Row,
          ]
        : []),
      { kind: "title", key: "t-places", text: "Etsi koulusta" },
      { kind: "shortcuts", key: "shortcuts" },
      ...(favourites.length
        ? [
            { kind: "title", key: "t-favourites", text: "Suosikit" } as Row,
            ...grouped(favourites, (room, first, last): Row => ({
              kind: "room",
              key: `favourite-${room.id}`,
              room,
              icon: "favourite",
              first,
              last,
            })),
          ]
        : []),
      ...(recent.length
        ? [
            { kind: "title", key: "t-recent", text: "Viimeisimmät" } as Row,
            ...grouped(recent, (room, first, last): Row => ({
              kind: "room",
              key: `recent-${room.id}`,
              room,
              icon: "recent",
              first,
              last,
            })),
          ]
        : []),
    ];
  }, [favouriteRoomIds, friends, hits, lesson, nearFloor, query, recentRoomIds, rooms, roomsById, shortcut]);

  // A row of a grouped card: rounded where the run of rows starts and ends,
  // with a hairline above every row but the first.
  const cardRow = (
    first: boolean,
    last: boolean,
    pressed: boolean,
  ) => [
    styles.cardRow,
    { backgroundColor: pressed ? list.highlight : card },
    first && styles.cardTop,
    last && styles.cardBottom,
  ];

  const renderRow = ({ item: row }: { item: Row }) => {
    switch (row.kind) {
      case "title":
        return (
          <Text accessibilityRole="header" style={[styles.title, { color: list.label }]}>
            {row.text}
          </Text>
        );
      case "note":
        return <Text style={[styles.note, { color: list.secondaryLabel }]}>{row.text}</Text>;
      case "back":
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Takaisin"
            onPress={() => setShortcut(null)}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <PlatformSymbol
              ios="chevron.left"
              android="chevron_left"
              size={17}
              weight="semibold"
              tintColor={theme.accent}
            />
            <Text style={[styles.title, styles.backTitle, { color: list.label }]}>{row.label}</Text>
          </Pressable>
        );
      case "lesson": {
        if (!lesson) return null;
        const { pick, room } = lesson;
        const name = [pick.lesson.code, pick.lesson.title].filter(Boolean).join(" ");
        const detail = [
          name,
          `klo ${finnishTime(pick.lesson.start)}`,
          room?.floor != null ? `${room.floor}. kerros` : null,
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <Pressable
            accessibilityRole="button"
            disabled={!room}
            onPress={() => room && pickRoom(room.id)}
            style={({ pressed }) => cardRow(true, true, pressed)}
          >
            <PlaceDisc
              glyph={{ ios: "graduationcap.fill", android: "school" }}
              fill={theme.accent}
              tint={theme.map.pinRing}
            />
            <View style={styles.flex}>
              <Text style={[styles.rowTitle, { color: list.label }]} numberOfLines={1}>
                {room ? roomDisplayName(room) : pick.lesson.room || name}
              </Text>
              <Text style={[styles.rowSubtitle, { color: list.secondaryLabel }]} numberOfLines={1}>
                {detail}
              </Text>
            </View>
            {room ? <Chevron colour={list.tertiaryLabel} /> : null}
          </Pressable>
        );
      }
      case "shortcuts":
        return (
          <View style={styles.grid}>
            {SHORTCUTS.map((item) => {
              const colours = item.colours(theme);
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityLabel={item.label.replace("­", "")}
                  onPress={() => pickShortcut(item)}
                  style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}
                >
                  <PlaceDisc glyph={item.glyph} fill={colours.fill} tint={colours.tint} size={56} />
                  <Text
                    style={[styles.shortcutLabel, { color: list.label }]}
                    numberOfLines={2}
                    textBreakStrategy="highQuality"
                    android_hyphenationFrequency="normal"
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        );
      case "room":
        return (
          <Pressable
            accessibilityRole="button"
            onPress={() => pickRoom(row.room.id)}
            style={({ pressed }) => cardRow(row.first, row.last, pressed)}
          >
            {!row.first ? (
              <View style={[styles.separator, { backgroundColor: list.separator }]} />
            ) : null}
            {row.icon === "recent" ? (
              <PlaceDisc
                glyph={{ ios: "clock", android: "schedule" }}
                fill={list.fill}
                tint={list.secondaryLabel}
                size={32}
              />
            ) : row.icon === "favourite" ? (
              <PlaceDisc
                glyph={{ ios: "star.fill", android: "star" }}
                fill={theme.accentTint}
                tint={theme.accent}
                size={32}
              />
            ) : null}
            <View style={styles.flex}>
              <Text style={[styles.rowTitle, { color: list.label }]} numberOfLines={1}>
                {roomDisplayName(row.room)}
              </Text>
              <Text style={[styles.rowSubtitle, { color: list.secondaryLabel }]} numberOfLines={1}>
                {row.icon !== "room" && row.room.floor != null
                  ? `${row.room.floor}. kerros`
                  : roomKindLine(row.room)}
              </Text>
            </View>
          </Pressable>
        );
      case "friend": {
        const colour = row.friend.color || theme.accent;
        const location = friendPlaceLabel(row.friend.place, new Date());
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${row.friend.name}, ${location}`}
            onPress={() => {
              close();
              onFriendSelect(row.friend.id);
            }}
            style={({ pressed }) => cardRow(row.first, row.last, pressed)}
          >
            {!row.first ? (
              <View style={[styles.separator, { backgroundColor: list.separator }]} />
            ) : null}
            <View style={[styles.avatar, { backgroundColor: colour }]}>
              <Text style={[styles.initial, { color: getReadableLabelColor(colour) }]}>
                {(row.friend.name.trim()[0] ?? "?").toLocaleUpperCase("fi-FI")}
              </Text>
            </View>
            <View style={styles.flex}>
              <Text style={[styles.rowTitle, { color: list.label }]} numberOfLines={1}>
                {row.friend.name}
              </Text>
              <Text style={[styles.rowSubtitle, { color: list.secondaryLabel }]} numberOfLines={1}>
                {location}
              </Text>
            </View>
          </Pressable>
        );
      }
    }
  };

  return (
    <>
      <View style={styles.fieldRow}>
        <Pressable
          // The whole capsule takes the tap, not only the text inside it.
          onPress={() => inputRef.current?.focus()}
          accessible={false}
          style={[styles.field, { backgroundColor: list.fill }]}
        >
          <PlatformSymbol
            ios="magnifyingglass"
            android="search"
            size={16}
            weight="medium"
            tintColor={list.secondaryLabel}
          />
          <BottomSheetTextInput
            ref={inputRef as never}
            style={[styles.input, { color: list.label }]}
            placeholder="Hae tiloja ja kavereita"
            placeholderTextColor={list.secondaryLabel}
            selectionColor={theme.accent}
            value={query}
            onChangeText={setText}
            onFocus={() => onActiveChange(true)}
            returnKeyType="search"
            autoCorrect={false}
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => setText("")}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Tyhjennä haku"
            >
              <PlatformSymbol
                ios="xmark.circle.fill"
                android="cancel"
                size={16}
                tintColor={list.tertiaryLabel}
              />
            </Pressable>
          ) : null}
        </Pressable>
        {active ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sulje haku"
            hitSlop={6}
            onPress={close}
            style={({ pressed }) => [!HAS_LIQUID_GLASS && pressed && styles.pressed]}
          >
            <GlassSurface radius={FIELD_HEIGHT / 2} interactive solid={card} style={styles.sideButton}>
              <PlatformSymbol
                ios="xmark"
                android="close"
                size={14}
                weight="semibold"
                tintColor={list.secondaryLabel}
              />
            </GlassSurface>
          </Pressable>
        ) : me ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Oma profiili"
            hitSlop={6}
            onPress={onMePress}
            style={({ pressed }) => [
              styles.sideButton,
              styles.meAvatar,
              { backgroundColor: me.color },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.initial, { color: getReadableLabelColor(me.color) }]}>
              {(me.name.trim()[0] ?? "?").toLocaleUpperCase("fi-FI")}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {active ? (
        <BottomSheetFlatList
          data={rows}
          keyExtractor={(row) => row.key}
          renderItem={renderRow}
          scrollEventsHandlersHook={scrollHandlers}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.results}
        />
      ) : (
        children
      )}
    </>
  );
}

function Chevron({ colour }: { colour: string }) {
  return (
    <PlatformSymbol
      ios="chevron.right"
      android="chevron_right"
      size={13}
      weight="semibold"
      tintColor={colour}
    />
  );
}

const styles = StyleSheet.create({
  fieldRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
  },
  field: {
    flex: 1,
    height: FIELD_HEIGHT,
    borderRadius: FIELD_HEIGHT / 2,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  // Type set through `fonts`, so it follows `IOS_TYPEFACE` with the rest of the app.
  input: { ...fonts.regular, flex: 1, fontSize: 17, paddingVertical: 0 },
  sideButton: {
    width: FIELD_HEIGHT,
    height: FIELD_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  meAvatar: { borderRadius: FIELD_HEIGHT / 2 },
  pressed: { opacity: 0.6 },
  results: { paddingHorizontal: 16, paddingBottom: 120 },
  title: { ...fonts.bold, fontSize: 22, marginTop: 14, marginBottom: 8 },
  note: { ...fonts.regular, fontSize: 15, textAlign: "center", marginTop: 24 },
  back: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 14, marginBottom: 8 },
  backTitle: { marginTop: 0, marginBottom: 0 },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 56,
  },
  cardTop: { borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  cardBottom: { borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  separator: {
    position: "absolute",
    top: 0,
    left: 14,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  flex: { flex: 1 },
  rowTitle: { ...fonts.regular, fontSize: 17 },
  rowSubtitle: { ...fonts.regular, fontSize: 14, marginTop: 1 },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 14 },
  shortcut: { width: "25%", alignItems: "center", gap: 6 },
  shortcutLabel: { ...fonts.regular, fontSize: 12, textAlign: "center", paddingHorizontal: 2 },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  initial: { ...fonts.semiBold, fontSize: 15 },
});
