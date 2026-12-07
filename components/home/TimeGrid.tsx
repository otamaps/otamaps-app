import { PlatformSymbol } from "@/components/PlatformSymbol";
import { LunchPill } from "@/components/schedule/LunchPill";
import { AppText, useTheme } from "@/components/ui";
import { colors, radii } from "@/constants/theme";
import { fonts } from "@/constants/typography";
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
  daysAround,
} from "@/lib/wilma/dayAgendaCore";
import type { SchoolDay } from "@/lib/wilma/wilmaHome";
import { parseLocalISO, shortDateLabel, weekdayLabel } from "@/lib/wilma/scheduleDates";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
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
const HOUR_COUNT = GRID_HOURS.end - GRID_HOURS.start;
/**
 * Everything on screen that is not the grid's hours: status bar, the bar
 * with its large title, the date line and switch, the column headings and
 * the tab bar. What is left is shared out between the hours, so a whole
 * school day fits on screen without scrolling, as a calendar's does.
 */
const RESERVED_HEIGHT = 358;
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
  /** A day's heading or lesson was tapped. */
  onOpenDay: (iso: string) => void;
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
export function TimeGrid({ mode, selectedISO, todayISO, clock, dayFor, version, onSettle, onShowDay, onOpenDay }: Props) {
  const screen = useWindowDimensions();
  // An estimate until laid out. Keep it in step with the grid's padding: a
  // wrong guess changes the column width on the first layout, which resets
  // the scroll position (see below).
  const [width, setWidth] = useState(screen.width - SIDE_PADDING * 2 - GUTTER);
  const perPage = mode === "week" ? 7 : mode === "three" ? 3 : 1;
  const columnWidth = width / perPage;
  // The day view's date is in the strip above, so its column has no heading.
  const headingHeight = mode === "day" ? 0 : HEADING_HEIGHT;
  const reserved = mode === "day" ? DAY_RESERVED_HEIGHT : RESERVED_HEIGHT;
  const hourHeight = Math.min(MAX_HOUR, Math.max(MIN_HOUR, (screen.height - reserved) / HOUR_COUNT));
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
    <View style={styles.grid}>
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
          extraData={[version, clock, columnWidth, hourHeight]}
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
  onOpenDay: (iso: string) => void;
}) {
  const theme = useTheme();
  const date = parseLocalISO(iso) ?? new Date();
  const isToday = iso === todayISO;
  const narrow = layout === "narrow";
  const wide = layout === "wide";
  const weekend = date.getDay() === 0 || date.getDay() === 6;

  const rows = useMemo(
    () =>
      day
        ? buildAgenda(
            day.agenda,
            day.lunch ? { start: day.lunch.startTime, end: day.lunch.endTime } : null,
            day.exams.map((exam) => exam.course),
          ).filter((row) => row.kind !== "free")
        : null,
    [day],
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
        onPress={() => onOpenDay(iso)}
        accessibilityRole="button"
        accessibilityLabel={`${weekdayLabel(date)} ${shortDateLabel(date)}${day?.exams.length ? ", koe" : ""}, avaa päivä`}
        style={[styles.heading, { height: headingHeight }]}
      >
        <View>
          <AppText variant="caption" color={isToday ? "accent" : weekend ? "textFaint" : "textMuted"}>
            {WEEKDAY_SHORT[date.getDay()]}
          </AppText>
          {/* Beside the weekday and out of the layout, so a day with no
              exam does not keep an empty slot that makes the row taller. */}
          {day?.exams.length ? <View style={[styles.examDot, { backgroundColor: theme.accent }]} /> : null}
        </View>
        <View style={[styles.headingDate, isToday && { backgroundColor: theme.accent }]}>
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

        {rows === null ? (
          <ActivityIndicator style={styles.loading} color={theme.textMuted} />
        ) : wide && rows.length === 0 ? (
          <AppText variant="bodySmall" color="textMuted" style={styles.emptyDay}>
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
            const secondary = isNow ? colors.textOnDark : theme.textSecondary;
            // Side by side, a title has about 40pt in the three-day view and
            // shows four letters; the course code fits whole.
            const label = narrow || laneCount > 1 ? row.code || row.title : row.title;
            const times = narrow
              ? finnishClock(row.start)
              : `${finnishClock(row.start)}–${finnishClock(row.end)}`;
            const lunchLabel = row.lunch
              ? `${finnishClock(row.lunch.start)}–${finnishClock(row.lunch.end)}`
              : "";
            const meta = wide
              ? [row.code, row.room, row.teacher].filter(Boolean).join(" · ")
              : row.room;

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
            const showLunch = wide && !!row.lunch && take(LINE.micro);
            const showNow = wide && isNow && take(LINE.caption);
            const titleLines = Math.min(narrow ? 3 : 2, 1 + Math.max(0, Math.floor(room / titleLine)));

            const lunchTop = row.lunch ? at(row.lunch.start) - top : 0;
            const lunchHeight = row.lunch ? at(row.lunch.end) - at(row.lunch.start) : 0;
            return (
              <Pressable
                key={`${row.start}-${row.code}-${index}`}
                // In the day view a lesson is already the day on screen, so it
                // is read as text rather than offered as a button that does nothing.
                onPress={wide ? undefined : () => onOpenDay(iso)}
                accessibilityRole={wide ? "text" : "button"}
                accessibilityLabel={`${row.title}, ${finnishClock(row.start)}–${finnishClock(row.end)}${row.room ? `, ${row.room}` : ""}${row.exam ? ", koe" : ""}${row.lunch ? `, lounas ${lunchLabel}` : ""}`}
                style={[
                  styles.block,
                  frame,
                  { backgroundColor: isNow ? theme.accent : theme.event },
                  state === "past" && styles.past,
                ]}
              >
                {/* The lunch break at its own time inside the lesson, under
                    the text, as a calendar draws an event within another. */}
                {row.lunch && lunchHeight > 0 ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.lunchBand,
                      { top: lunchTop, height: lunchHeight, backgroundColor: theme.lunchFill },
                      // Faded on the current lesson, whose white text would
                      // vanish against the pale yellow where the two meet.
                      isNow && styles.lunchBandNow,
                    ]}
                  >
                    {lunchHeight >= 12 ? (
                      <PlatformSymbol ios="fork.knife" android="restaurant" size={10} tintColor={theme.lunchText} />
                    ) : null}
                  </View>
                ) : null}
                {/* A view, not a border: a left border on a rounded block
                    bends into the corners instead of running straight. */}
                <View pointerEvents="none" style={[styles.edge, { backgroundColor: theme.accent }]} />
                {row.exam ? (
                  <View pointerEvents="none" style={[styles.examOutline, { borderColor: theme.accent }]} />
                ) : null}
                <AppText
                  variant={wide ? "rowTitle" : "caption"}
                  numberOfLines={titleLines}
                  style={[fonts.semiBold, { color: isNow ? colors.textOnDark : theme.eventText }]}
                >
                  {row.exam ? `Koe · ${label}` : label}
                </AppText>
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
                    style={[fonts.regular, { color: secondary }]}
                  >
                    {meta}
                  </AppText>
                ) : null}
                {showLunch ? (
                  <AppText
                    variant="micro"
                    numberOfLines={1}
                    style={[styles.tabular, { color: isNow ? colors.textOnDark : theme.lunchText }]}
                  >
                    {`Lounas ${lunchLabel}`}
                  </AppText>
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
          <View pointerEvents="none" style={[styles.nowLine, { top: nowTop - 1, backgroundColor: theme.accent }]}>
            <View style={[styles.nowDot, { backgroundColor: theme.accent }]} />
          </View>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  grid: { flexDirection: "row", paddingHorizontal: SIDE_PADDING, paddingBottom: 16 },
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
  examOutline: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderWidth: 1.5, borderRadius: radii.sm },
  tabular: { fontVariant: ["tabular-nums"] },
  lunchBand: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingRight: 4,
  },
  lunchBandNow: { opacity: 0.3 },
  emptyDay: { textAlign: "center", marginTop: 40 },
  past: { opacity: 0.45 },
  lunchAlone: { position: "absolute" },
  nowLine: { position: "absolute", left: 0, right: 0, height: 2, zIndex: 2 },
  nowDot: { position: "absolute", left: -4, top: -3, width: 8, height: 8, borderRadius: radii.pill },
});
