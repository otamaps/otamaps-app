import { FriendFaces } from "@/components/friends/FriendFaces";
import { LunchPill } from "@/components/schedule/LunchPill";
import { AppText, Pressable, useTheme } from "@/components/ui";
import { colors, radii } from "@/constants/theme";
import { fonts } from "@/constants/typography";
import { type FriendDay, firstNames, friendsFree, friendsInLesson } from "@/lib/todayCardCore";
import {
  type AgendaRow,
  type ViewMode,
  buildAgenda,
  finnishClock,
  GRID_HOURS,
  layoutLanes,
  minutesOf,
  mondayOf,
  rowStatus,
  roomBadge,
  daysAround,
} from "@/lib/wilma/dayAgendaCore";
import type { SchoolDay } from "@/lib/wilma/wilmaHome";
import { parseLocalISO, shortDateLabel, weekdayLabel } from "@/lib/wilma/scheduleDates";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet,
  View,
  type ViewToken,
  useWindowDimensions,
} from "react-native";
import { FlatList as GHFlatList } from "react-native-gesture-handler";

const WEEKDAY_SHORT = ["Su", "Ma", "Ti", "Ke", "To", "Pe", "La"];
/** Wide enough for "17" right-aligned 6pt before the first column's rule. */
const GUTTER = 30;
/** Matches the date line's and the switch's 16pt edges above the grid. */
const SIDE_PADDING = 16;
/** The weekday over a 30pt date circle; the exam dot takes no height. */
const HEADING_HEIGHT = 50;
/** Padding inside a lesson block, above and below its text. */
const BLOCK_PAD = 4;
/** Line heights of the variants a block's text uses (constants/typography). */
const LINE = { caption: 16, micro: 14, rowTitle: 20 };
/** The line height of `bodySmall`, which an empty day's text uses. */
const EMPTY_DAY_LINE = 20;
/** The narrowest block that shows its room beside the title. */
const MIN_ROOM_BLOCK_WIDTH = 56;
/** Friends' faces on a block, in the day view and in the three-day view. */
const FACE = { wide: 26, medium: 18 };
/** One array for every column with no friends on it, so the memo holds. */
const NO_FRIENDS: FriendDay[] = [];
const HOUR_COUNT = GRID_HOURS.end - GRID_HOURS.start;
/**
 * Everything on screen that is not the grid's hours: status bar, the bar
 * with its large title, the date line and switch, the column headings and
 * the tab bar. What is left is shared out between the hours, so a whole
 * school day fits on screen without scrolling, as a calendar's does.
 * Measured with the taller status bar of a phone with a Dynamic Island.
 */
const RESERVED_HEIGHT = 374;
/** The day view has the date strip above it in place of column headings. */
const DAY_RESERVED_HEIGHT = 400;
const MIN_HOUR = 40;
const MAX_HOUR = 80;
/** How far the grid runs from today, in weeks, as the day view's strip does. */
const WEEKS_BACK = 12;
const WEEKS_AHEAD = 30;
/** A constant: FlatList throws if this changes identity after mount. */
const VIEWABILITY = { itemVisiblePercentThreshold: 50 };

type Props = {
  /** Columns on screen: one day, three, or Monday to Friday. */
  mode: ViewMode;
  /** The first day on screen. In the week view, a Monday. */
  selectedISO: string;
  todayISO: string;
  clock: string;
  /** The loaded day, or `undefined` while its week is still on its way. */
  dayFor: (iso: string) => SchoolDay | undefined;
  /** Changes whenever a week arrives, so the columns redraw. */
  version: unknown;
  /** The grid came to rest with `iso` as its first column. */
  onSettle: (iso: string) => void;
  /** `iso` came into view; its week should be fetched. */
  onShowDay: (iso: string) => void;
  /** A day's heading or lesson was tapped. Without it, neither is a button. */
  onOpenDay?: (iso: string) => void;
  /** A lesson was tapped, in any view. Without it a tap opens the lesson's day. */
  onOpenLesson?: (iso: string, row: Extract<AgendaRow, { kind: "lesson" }>) => void;
  /**
   * Friends with lessons shared for a day. Given, the grid shows who shares
   * each lesson and draws the free periods, with who else is free in them.
   */
  friendsOn?: (iso: string) => FriendDay[];
  /**
   * A fixed height for an hour, for a grid that is not the screen's main
   * content (a friend's sheet). Without it, the hours share out the screen.
   */
  hourHeight?: number;
  /** Space either side of the grid, where its container has none of its own. */
  sidePadding?: number;
};

/**
 * School days side by side on a time grid, as a calendar shows a few days
 * or a week: a column a day, each lesson a block at its time and as tall as
 * it is long, the lunch break laid over the lesson that holds it, and a line
 * at the current time.
 *
 * The columns scroll sideways under a fixed column of hours, a day at a
 * time in the three-day view and a week at a time in the week view, and
 * report the first day on screen once they come to rest. The week view's
 * pages are always Monday to Sunday.
 */
export function TimeGrid({
  mode,
  selectedISO,
  todayISO,
  clock,
  dayFor,
  version,
  onSettle,
  onShowDay,
  onOpenDay,
  onOpenLesson,
  friendsOn,
  hourHeight: fixedHourHeight,
  sidePadding = SIDE_PADDING,
}: Props) {
  const screen = useWindowDimensions();
  // An estimate until laid out. Keep it in step with the grid's padding: a
  // wrong guess changes the column width on the first layout, which resets
  // the scroll position (see below).
  const [width, setWidth] = useState(screen.width - sidePadding * 2 - GUTTER);
  const perPage = mode === "week" ? 7 : mode === "three" ? 3 : 1;
  const columnWidth = width / perPage;
  // The day view's date is in the strip above, so its column has no heading.
  const headingHeight = mode === "day" ? 0 : HEADING_HEIGHT;
  const reserved = mode === "day" ? DAY_RESERVED_HEIGHT : RESERVED_HEIGHT;
  const hourHeight =
    fixedHourHeight ?? Math.min(MAX_HOUR, Math.max(MIN_HOUR, (screen.height - reserved) / HOUR_COUNT));
  const layout = mode === "week" ? "narrow" : mode === "three" ? "medium" : "wide";

  const days = useMemo(() => daysAround(todayISO, WEEKS_BACK, WEEKS_AHEAD), [todayISO]);
  const targetIndex = Math.max(0, days.indexOf(mode === "week" ? mondayOf(selectedISO) : selectedISO));

  // Where the grid rests, so a selection it reported itself does not make it
  // scroll again, while one made elsewhere (a swipe, the switch) does.
  const list = useRef<GHFlatList<string>>(null);
  const restingIndex = useRef(targetIndex);
  const restingWidth = useRef(columnWidth);
  useEffect(() => {
    if (restingWidth.current !== columnWidth) {
      // The grid's width was only an estimate until laid out; keep the same
      // day in place rather than the same pixel offset.
      restingWidth.current = columnWidth;
      restingIndex.current = targetIndex;
      list.current?.scrollToOffset({ offset: targetIndex * columnWidth, animated: false });
      return;
    }
    if (restingIndex.current === targetIndex) return;
    restingIndex.current = targetIndex;
    list.current?.scrollToOffset({ offset: targetIndex * columnWidth, animated: true });
  }, [targetIndex, columnWidth]);

  // Only a scroll the reader made moves the selection. iOS reports the end
  // of a programmatic scroll the same way as the end of a flick, and taking
  // that as a choice sent the grid to its first day — twelve weeks back —
  // whenever it was opened before it had found its place.
  const dragging = useRef(false);
  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!dragging.current) return;
    dragging.current = false;
    // Rounded to whole pages in the week view. A slow drag is reported from
    // where the finger lifted, before the snap moves anything, and the snap
    // goes to the nearest week: rounding to the nearest day there settled on
    // a Friday of the old week while the grid snapped on to the next one.
    // The days start on a Monday, so a page of seven is always a week.
    const step = mode === "week" ? perPage : 1;
    const index = Math.round(event.nativeEvent.contentOffset.x / (columnWidth * step)) * step;
    const iso = days[Math.min(days.length - 1, Math.max(0, index))];
    restingIndex.current = days.indexOf(iso);
    if (iso !== selectedISO) onSettle(iso);
  };

  const onShowDayRef = useRef(onShowDay);
  useEffect(() => {
    onShowDayRef.current = onShowDay;
  }, [onShowDay]);
  // Stable for the list's lifetime: FlatList throws if it is swapped.
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ViewToken<string>[] }) => {
    for (const { item } of viewableItems) onShowDayRef.current(item);
  }, []);

  return (
    <View style={[styles.grid, { paddingHorizontal: sidePadding }]}>
      <View style={{ width: GUTTER }}>
        <View style={{ height: headingHeight }} />
        <View style={{ height: HOUR_COUNT * hourHeight }}>
          {Array.from({ length: HOUR_COUNT + 1 }, (_, index) => (
            <AppText
              key={index}
              variant="caption"
              color="textMuted"
              style={[styles.hourLabel, { top: index * hourHeight - 8 }]}
            >
              {`${GRID_HOURS.start + index}`}
            </AppText>
          ))}
        </View>
      </View>
      <View style={styles.listFrame} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <GHFlatList
          ref={list}
          key={mode}
          horizontal
          data={days}
          extraData={[version, clock, columnWidth, hourHeight, friendsOn]}
          keyExtractor={(iso) => iso}
          showsHorizontalScrollIndicator={false}
          snapToInterval={mode === "week" ? width : columnWidth}
          decelerationRate="fast"
          disableIntervalMomentum={mode === "week"}
          // A starting offset, so the grid opens in place rather than
          // scrolling there after its first layout…
          contentOffset={{ x: targetIndex * columnWidth, y: 0 }}
          // …and the index too, which is what tells the list which columns to
          // draw first. With the offset alone it drew the first few days,
          // twelve weeks back, and left the screen blank until a drag.
          initialScrollIndex={targetIndex}
          onScrollBeginDrag={() => {
            dragging.current = true;
          }}
          // A slow drag let go without a flick may come to rest with no
          // momentum phase, and so no momentum end to report it.
          onScrollEndDrag={(event) => {
            if (Math.abs(event.nativeEvent.velocity?.x ?? 0) < 0.05) onScrollEnd(event);
          }}
          getItemLayout={(_, index) => ({ length: columnWidth, offset: columnWidth * index, index })}
          onMomentumScrollEnd={onScrollEnd}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={VIEWABILITY}
          initialNumToRender={perPage * 2}
          windowSize={5}
          renderItem={({ item: iso }) => (
            <DayColumn
              iso={iso}
              day={dayFor(iso)}
              width={columnWidth}
              hourHeight={hourHeight}
              todayISO={todayISO}
              // Only today's column reads the clock. Handing it to every column
              // would redraw them all on each 30 s tick, defeating the memo.
              clock={iso === todayISO ? clock : ""}
              layout={layout}
              headingHeight={headingHeight}
              weekStart={iso === mondayOf(iso)}
              onOpenDay={onOpenDay}
              onOpenLesson={onOpenLesson}
              friends={friendsOn?.(iso) ?? NO_FRIENDS}
              showFree={!!friendsOn}
            />
          )}
        />
      </View>
    </View>
  );
}

const DayColumn = memo(function DayColumn({
  iso,
  day,
  width,
  hourHeight,
  todayISO,
  clock,
  layout,
  headingHeight,
  weekStart,
  onOpenDay,
  onOpenLesson,
  friends,
  showFree,
}: {
  iso: string;
  day: SchoolDay | undefined;
  width: number;
  hourHeight: number;
  todayISO: string;
  clock: string;
  /** How much a lesson block says: code and start, title and times, or all of it. */
  layout: "narrow" | "medium" | "wide";
  headingHeight: number;
  weekStart: boolean;
  onOpenDay?: (iso: string) => void;
  onOpenLesson?: Props["onOpenLesson"];
  friends: FriendDay[];
  showFree: boolean;
}) {
  const theme = useTheme();
  const date = parseLocalISO(iso) ?? new Date();
  const isToday = iso === todayISO;
  const narrow = layout === "narrow";
  const wide = layout === "wide";
  const weekend = date.getDay() === 0 || date.getDay() === 6;

  const agenda = useMemo(
    () =>
      day
        ? buildAgenda(
            day.agenda,
            day.lunch ? { start: day.lunch.startTime, end: day.lunch.endTime } : null,
            day.exams.map((exam) => exam.course),
          )
        : null,
    [day],
  );
  // Apart from the rest: a free period lies behind a lunch in it, where the
  // lanes would set the two side by side as they do clashing lessons.
  const freeRows = useMemo(
    () => (showFree ? (agenda ?? []).filter((row) => row.kind === "free") : []),
    [agenda, showFree],
  );
  const rows = useMemo(
    () =>
      agenda
        ? agenda.filter(
            (row): row is Exclude<AgendaRow, { kind: "free" }> =>
              row.kind !== "free" &&
              // A lunch inside a free period is said by that period's block.
              !(
                row.kind === "lunch" &&
                freeRows.some(
                  (free) =>
                    minutesOf(free.start) <= minutesOf(row.start) && minutesOf(row.end) <= minutesOf(free.end),
                )
              ),
          )
        : null,
    [agenda, freeRows],
  );
  const lanes = useMemo(() => (rows ? layoutLanes(rows) : []), [rows]);

  const perMinute = hourHeight / 60;
  const bodyHeight = HOUR_COUNT * hourHeight;
  const at = (value: string) =>
    Math.min(bodyHeight, Math.max(0, (minutesOf(value) - GRID_HOURS.start * 60) * perMinute));
  const nowTop = (minutesOf(clock) - GRID_HOURS.start * 60) * perMinute;
  const status = (row: AgendaRow) =>
    iso < todayISO ? "past" : iso > todayISO ? "future" : rowStatus(row, clock);

  return (
    <View style={[{ width }, styles.column]}>
      {headingHeight > 0 ? (
      <Pressable
        onPress={onOpenDay ? () => onOpenDay(iso) : undefined}
        disabled={!onOpenDay}
        accessibilityRole={onOpenDay ? "button" : "text"}
        accessibilityLabel={`${weekdayLabel(date)} ${shortDateLabel(date)}${day?.exams.length ? ", koe" : ""}${onOpenDay ? ", avaa päivä" : ""}`}
        style={[styles.heading, { height: headingHeight }]}
      >
        <View>
          <AppText variant="caption" color={isToday ? "accent" : "textMuted"}>
            {WEEKDAY_SHORT[date.getDay()]}
          </AppText>
          {/* Beside the weekday and out of the layout, so a day with no
              exam does not keep an empty slot that makes the row taller. */}
          {day?.exams.length ? <View style={[styles.examDot, { backgroundColor: theme.accent }]} /> : null}
        </View>
        {/* Not collapsable, or it is square on Android once the day changes; see
            `StripCell` in `WilmaHome`. */}
        <View collapsable={false} style={[styles.headingDate, isToday && { backgroundColor: theme.accent }]}>
          <AppText
            variant="rowTitle"
            style={{
              color: isToday ? colors.textOnDark : weekend ? theme.textMuted : theme.text,
              ...(isToday ? fonts.semiBold : fonts.regular),
            }}
          >
            {date.getDate()}
          </AppText>
        </View>
      </Pressable>
      ) : null}

      <View
        style={[
          { height: bodyHeight },
          // The separators and the weekend wash belong to the hours only, as
          // in Apple Calendar; on the whole column they ran up between the
          // headings. Every separator is a hairline, so the grid keeps one
          // weight; a week's first day is marked by a darker grey instead.
          {
            borderLeftColor: weekStart ? theme.textFaint : theme.border,
            borderLeftWidth: StyleSheet.hairlineWidth,
          },
          // Weekends are washed over, so they read as days off at a glance.
          weekend && { backgroundColor: theme.offDay },
        ]}
      >
        {Array.from({ length: HOUR_COUNT + 1 }, (_, index) => (
          <View
            key={index}
            style={[styles.hourRule, { top: index * hourHeight, backgroundColor: theme.border }]}
          />
        ))}

        {freeRows.map((free) => {
          const top = at(free.start);
          const blockHeight = Math.max(18, at(free.end) - top - 2);
          const state = status(free);
          const isNow = state === "now";
          const lunch = agenda?.find(
            (row) =>
              row.kind === "lunch" &&
              minutesOf(free.start) <= minutesOf(row.start) &&
              minutesOf(row.end) <= minutesOf(free.end),
          );
          const together = friendsFree(free, friends);
          const times = `${finnishClock(free.start)}–${finnishClock(free.end)}`;
          const titleLine = wide ? LINE.rowTitle : LINE.caption;
          const timeLine = wide ? LINE.caption : LINE.micro;
          const inside = blockHeight - BLOCK_PAD * 2;
          return (
            <View
              key={`free-${free.start}`}
              accessible
              accessibilityLabel={[
                `Vapaata ${times}`,
                lunch ? `lounas ${finnishClock(lunch.start)}–${finnishClock(lunch.end)}` : null,
                together.length ? `myös ${firstNames(together)}` : null,
              ]
                .filter(Boolean)
                .join(", ")}
              style={[
                styles.block,
                styles.free,
                {
                  top,
                  height: blockHeight,
                  left: 2,
                  width: width - 6,
                  borderColor: isNow ? theme.accent : theme.textFaint,
                },
              ]}
            >
              {/* A week's column is too narrow for the word; there the empty
                  dashed block says it. */}
              {!narrow && inside >= titleLine ? (
                <AppText
                  variant={wide ? "rowTitle" : "caption"}
                  color={state === "past" ? "textMuted" : "text"}
                  numberOfLines={1}
                  style={fonts.semiBold}
                >
                  Vapaata
                </AppText>
              ) : null}
              {!narrow && inside >= titleLine + timeLine ? (
                <AppText
                  variant={wide ? "caption" : "micro"}
                  color={state === "past" ? "textMuted" : "textSecondary"}
                  numberOfLines={1}
                  style={[fonts.regular, styles.tabular]}
                >
                  {times}
                </AppText>
              ) : null}
              {lunch && (narrow || inside >= titleLine + timeLine + 24) ? (
                <LunchPill
                  start={finnishClock(lunch.start)}
                  end={finnishClock(lunch.end)}
                  size={wide ? "full" : narrow ? "icon" : "times"}
                />
              ) : null}
              {!narrow && together.length ? (
                <View pointerEvents="none" style={[wide ? styles.facesWide : styles.facesMedium, state === "past" && styles.pastFaces]}>
                  <FriendFaces
                    friends={together}
                    size={wide ? FACE.wide : FACE.medium}
                    max={wide ? 3 : 1}
                    ring={theme.bg}
                  />
                </View>
              ) : null}
            </View>
          );
        })}

        {rows === null ? (
          <ActivityIndicator style={styles.loading} color={theme.textMuted} />
        ) : wide && rows.length === 0 ? (
          <AppText
            variant="bodySmall"
            color="textMuted"
            // Between two hour lines, which would otherwise run through it.
            style={[styles.emptyDay, { top: 1.5 * hourHeight - EMPTY_DAY_LINE / 2 }]}
          >
            {weekend ? "Viikonloppu" : "Ei tunteja tänä päivänä."}
          </AppText>
        ) : (
          rows.map((row, index) => {
            const top = at(row.start);
            const blockHeight = Math.max(18, at(row.end) - top - 2);
            const { lane, lanes: laneCount } = lanes[index];
            const laneWidth = (width - 4) / laneCount;
            const frame = { top, height: blockHeight, left: 2 + lane * laneWidth, width: laneWidth - 2 };

            if (row.kind === "lunch") {
              // Lunch in a free period: the same pill, at its time.
              return (
                <View key={`lunch-${row.start}`} pointerEvents="none" style={[styles.lunchAlone, { top, left: frame.left }]}>
                  <LunchPill
                    start={finnishClock(row.start)}
                    end={finnishClock(row.end)}
                    size={wide ? "full" : narrow ? "icon" : "times"}
                  />
                </View>
              );
            }
            const state = status(row);
            const isNow = state === "now";
            const past = state === "past";
            // A lesson takes its palkki's colour; one with no palkki (not a
            // selected course, or a friend's lesson) keeps the accent's.
            const tone = row.palkki ? theme.palkki[(row.palkki - 1) % theme.palkki.length] : null;
            const fill = past ? theme.pastLesson : isNow ? (tone?.solid ?? theme.accent) : (tone?.fill ?? theme.event);
            const edge = past ? theme.textFaint : (tone?.edge ?? theme.accent);
            const titleColour = past ? theme.pastLessonText : isNow ? colors.textOnDark : (tone?.text ?? theme.eventText);
            const secondary = past ? theme.pastLessonText : isNow ? colors.textOnDark : (tone?.muted ?? theme.eventMuted);
            // The course code, not the title: titles repeat across subjects
            // ("Kertaus" is a maths course and a biology one), while a code
            // names one course. It is also short enough to fit whole in a
            // narrow column. The title stands in only when there is no code.
            const label = row.code || row.title;
            const times = narrow
              ? finnishClock(row.start)
              : `${finnishClock(row.start)}–${finnishClock(row.end)}`;
            // The room beside the course code, on the title's first line, so it
            // shows on every lesson however short, rather than on a line below
            // that a short lesson has no height for.
            // Left out of a block too narrow to hold both: in the week view a
            // column is about 45pt, and the room would squeeze the course code
            // down to a letter or two.
            const roomLabel = row.room && frame.width >= MIN_ROOM_BLOCK_WIDTH ? roomBadge(row.room) : "";
            const lunchLabel = row.lunch
              ? `${finnishClock(row.lunch.start)}–${finnishClock(row.lunch.end)}`
              : "";
            // The teacher, in the day view, which has the width for it.
            const meta = wide ? row.teacher : "";

            // Lines are given out from the block's height, most important
            // first, so nothing is cut off half-drawn by the block's edge.
            const titleLine = wide ? LINE.rowTitle : LINE.caption;
            const metaLine = wide ? LINE.caption : LINE.micro;
            let room = blockHeight - BLOCK_PAD * 2 - titleLine;
            const take = (height: number) => {
              if (room < height) return false;
              room -= height;
              return true;
            };
            const showTime = take(metaLine);
            const showMeta = !!meta && take(metaLine);
            const showNow = wide && isNow && take(LINE.caption);
            // Friends in the same lesson. The day view has room at the end of
            // every block; three columns only under the text, so a short
            // lesson goes without there, and a week's columns always do.
            const together = narrow || laneCount > 1 ? [] : friendsInLesson(row, friends);
            const showFaces =
              together.length > 0 &&
              (wide || blockHeight >= BLOCK_PAD * 2 + titleLine + FACE.medium);
            const titleLines = Math.min(narrow ? 3 : 2, 1 + Math.max(0, Math.floor(room / titleLine)));

            return (
              <Pressable
                key={`${row.start}-${row.code}-${index}`}
                // With no sheet to open, as on a friend's timetable, a lesson
                // is read as text rather than offered as a button that does
                // nothing: in the day view its day is already on screen.
                onPress={
                  onOpenLesson
                    ? () => onOpenLesson(iso, row)
                    : wide || !onOpenDay
                      ? undefined
                      : () => onOpenDay(iso)
                }
                accessibilityRole={onOpenLesson || (!wide && onOpenDay) ? "button" : "text"}
                accessibilityLabel={`${row.title}, ${finnishClock(row.start)}–${finnishClock(row.end)}${row.room ? `, ${row.room}` : ""}${row.exam ? ", koe" : ""}${row.lunch ? `, lounas ${lunchLabel}` : ""}${together.length ? `, samalla tunnilla ${firstNames(together)}` : ""}`}
                style={({ pressed }) => [
                  styles.block,
                  frame,
                  { backgroundColor: fill },
                  onOpenLesson && pressed && styles.pressed,
                ]}
              >
                {/* A view, not a border: a left border on a rounded block
                    bends into the corners instead of running straight. */}
                <View pointerEvents="none" style={[styles.edge, { backgroundColor: edge }]} />
                {row.exam ? (
                  <View pointerEvents="none" style={[styles.examOutline, { borderColor: edge }]} />
                ) : null}
                {showFaces ? (
                  <View pointerEvents="none" style={[wide ? styles.facesWide : styles.facesMedium, past && styles.pastFaces]}>
                    <FriendFaces
                      friends={together}
                      size={wide ? FACE.wide : FACE.medium}
                      max={wide ? 3 : 1}
                      ring={fill}
                    />
                  </View>
                ) : null}
                <View style={[styles.titleRow, showFaces && wide && styles.clearOfFaces]}>
                  <AppText
                    variant={wide ? "rowTitle" : "caption"}
                    numberOfLines={titleLines}
                    style={[fonts.semiBold, styles.title, { color: titleColour }]}
                  >
                    {row.exam ? `Koe · ${label}` : label}
                  </AppText>
                  {roomLabel ? (
                    // A pill in the block's own colour, so the room reads as a
                    // label beside the title rather than a second title.
                    <View
                      style={[
                        styles.roomPill,
                        // Centred on the code's first line: the pill is 16pt
                        // tall, the day view's title line 20pt.
                        { marginTop: wide ? 2 : 0, backgroundColor: isNow ? theme.onSolidTint : `${edge}26` },
                      ]}
                    >
                      <AppText
                        variant="micro"
                        numberOfLines={1}
                        style={[fonts.semiBold, styles.room, { color: isNow ? colors.textOnDark : titleColour }]}
                      >
                        {roomLabel}
                      </AppText>
                    </View>
                  ) : null}
                </View>
                {showTime ? (
                  <AppText
                    variant={wide ? "caption" : "micro"}
                    numberOfLines={1}
                    style={[fonts.regular, styles.tabular, { color: secondary }]}
                  >
                    {times}
                  </AppText>
                ) : null}
                {showMeta ? (
                  <AppText
                    variant={wide ? "caption" : "micro"}
                    numberOfLines={1}
                    style={[fonts.regular, { color: secondary }, showFaces && wide && styles.clearOfFaces]}
                  >
                    {meta}
                  </AppText>
                ) : null}
                {/* The lunch break as a pill in the lesson's bottom corner, in
                    line with the text, clear of the title and the lines under
                    it. The times on the pill say when, so it need not sit at
                    the lunch's own height. */}
                {row.lunch ? (
                  <View pointerEvents="none" style={styles.lunchPill}>
                    <LunchPill
                      start={finnishClock(row.lunch.start)}
                      end={finnishClock(row.lunch.end)}
                      size={wide ? "full" : narrow || laneCount > 1 || showFaces ? "icon" : "times"}
                    />
                  </View>
                ) : null}
                {showNow ? (
                  <AppText variant="caption" style={[fonts.medium, { color: colors.textOnDark }]}>
                    {`Nyt · ${Math.max(0, minutesOf(row.end) - minutesOf(clock))} min jäljellä`}
                  </AppText>
                ) : null}
              </Pressable>
            );
          })
        )}

        {isToday && nowTop >= 0 && nowTop <= bodyHeight ? (
          // Centred on the minute: the line is 2pt, so it starts 1pt above.
          <View pointerEvents="none" style={[styles.nowLine, { top: nowTop - 1, backgroundColor: theme.nowLine }]}>
            <View style={[styles.nowDot, { backgroundColor: theme.nowLine }]} />
          </View>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  grid: { flexDirection: "row", paddingBottom: 16 },
  hourLabel: {
    position: "absolute",
    right: 6,
    left: 0,
    height: 16,
    lineHeight: 16,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  listFrame: { flex: 1 },
  column: { position: "relative" },
  heading: { alignItems: "center", justifyContent: "center", gap: 2 },
  examDot: { position: "absolute", right: -7, top: 6, width: 5, height: 5, borderRadius: radii.pill },
  headingDate: { width: 30, height: 30, borderRadius: radii.pill, alignItems: "center", justifyContent: "center" },
  hourRule: { position: "absolute", left: 0, right: 0, height: StyleSheet.hairlineWidth },
  loading: { marginTop: 24 },
  block: {
    position: "absolute",
    borderRadius: radii.sm,
    // The 3pt accent edge, then 4pt to the text.
    paddingLeft: 7,
    paddingRight: 4,
    paddingVertical: BLOCK_PAD,
    overflow: "hidden",
  },
  edge: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  // The title gives way to the room: a code cut short still says which
  // course, a room number cut short says nothing. Not `flex: 1`, which
  // would push the room to the far edge instead of beside the code.
  title: { flexShrink: 1 },
  // Right after the course code rather than in the block's corner, where a
  // capsule fought the block's tighter corner.
  roomPill: {
    flexShrink: 0,
    maxWidth: "70%",
    borderRadius: radii.pill,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  room: { fontVariant: ["tabular-nums"] },
  examOutline: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderWidth: 1.5, borderRadius: radii.sm },
  tabular: { fontVariant: ["tabular-nums"] },
  // In line with the text, past the 3pt accent edge.
  lunchPill: { position: "absolute", left: 7, bottom: BLOCK_PAD },
  // Dashed, with nothing behind it: time that is yours, not another lesson.
  free: { borderWidth: 1, borderStyle: "dashed", paddingLeft: 6, paddingVertical: BLOCK_PAD - 1 },
  facesWide: { position: "absolute", right: 8, top: 0, bottom: 0, justifyContent: "center" },
  facesMedium: { position: "absolute", right: 3, bottom: 3 },
  // Four faces wide, so a long teacher's name never runs under them.
  clearOfFaces: { marginRight: 100 },
  emptyDay: { position: "absolute", left: 0, right: 0, textAlign: "center" },
  // Only the faces: the text of a lesson that is over has to stay readable.
  pastFaces: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  lunchAlone: { position: "absolute" },
  nowLine: { position: "absolute", left: 0, right: 0, height: 2, zIndex: 2 },
  nowDot: { position: "absolute", left: -4, top: -3, width: 8, height: 8, borderRadius: radii.pill },
});
