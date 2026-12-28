import { OfflineNotice } from "@/components/OfflineNotice";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import { AppText, Pressable, SegmentedControl, StateView, useNativeHeader, useTheme } from "@/components/ui";
import { colors, radii } from "@/constants/theme";
import { tickSelection } from "@/lib/haptics";
import { fonts } from "@/constants/typography";
import {
  ensureCardNotifications,
  isLessonCardShowing,
  lessonCardHasContent,
  offerExactAlarms,
  startLessonLiveActivityNow,
  syncLessonLiveActivity,
} from "@/lib/lessonLiveActivity";
import { isNetworkError, isTransientNetworkError } from "@/lib/networkErrors";
import { reportHandledError } from "@/lib/sentry";
import { shareWeeksAhead } from "@/lib/scheduleAhead";
import { syncSharedWeeklySchedule } from "@/lib/sharedSchedule";
import { getScheduleAhead } from "@/lib/userPreferences";
import { useFriendsOnTimetable } from "@/lib/friendsOnTimetable";
import { type CardDay, todayCard } from "@/lib/todayCardCore";
import { updateWidgetDay } from "@/lib/widgetData";
import {
  pageDays,
  showNextSchoolDay,
  type ViewMode,
  visibleDays,
} from "@/lib/wilma/dayAgendaCore";
import { useWhileVisible } from "@/lib/useWhileVisible";
import { clearSession, fetchSchedule } from "@/lib/wilma/graphqlClient";
import { isWilmaSessionExpired } from "@/lib/wilma/wilmaErrors";
import {
  colourWeek,
  fetchPalkit,
  fetchSchoolWeek,
  fetchUnreadMessageCount,
  loadTimetableView,
  saveTimetableView,
  type SchoolDay,
  type SchoolWeek,
} from "@/lib/wilma/wilmaHome";
import {
  formatLocalISO,
  getActiveSchoolDay,
  getISOWeekNumber,
  getMondayOfWeek,
  getNextSchoolDay,
  parseLocalISO,
  shortDateLabel,
  weekdayLabel,
} from "@/lib/wilma/scheduleDates";
import { isLessonActivityRunning, isLiveActivityAvailable } from "@/modules/lesson-live-activity";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  ScrollView,
  Platform,
  RefreshControl,
  StyleSheet,
  View,
  type ViewToken,
} from "react-native";
import { FlatList as GHFlatList } from "react-native-gesture-handler";
import { TimeGrid } from "./TimeGrid";
import { ShareAheadCard } from "./ShareAheadCard";
import { TodayCard } from "./TodayCard";

const WEEKDAY_SHORT = ["Su", "Ma", "Ti", "Ke", "To", "Pe", "La"];

/** The timetable's views, for the switch beside the date. */
const VIEW_OPTIONS = [
  ["day", "Päivä"],
  ["three", "3 pv"],
  ["week", "Viikko"],
] as const satisfies readonly (readonly [ViewMode, string])[];

/** How many weeks ahead the card may look for the next day with lessons. */
const CARD_WEEKS_AHEAD = 3;

/**
 * The bar badge is a UIKit item feature from iOS 26 on. Before that the
 * count would silently not show, so older systems get a chip in the list
 * header instead.
 */
const IOS_BAR_BADGE = Platform.OS === "ios" && Number.parseInt(String(Platform.Version), 10) >= 26;

function nowClock(): string {
  return new Date().toTimeString().slice(0, 5);
}

function mondayISO(date: Date): string {
  return formatLocalISO(getMondayOfWeek(0, date));
}

function titleFor(date: Date, today: Date): string {
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  if (date.toDateString() === today.toDateString()) return "Tänään";
  if (date.toDateString() === tomorrow.toDateString()) return "Huomenna";
  return weekdayLabel(date);
}

function colourWeeks(
  weeks: Record<string, SchoolWeek>,
  palkit: Map<string, number> | null,
): Record<string, SchoolWeek> {
  return Object.fromEntries(Object.entries(weeks).map(([key, week]) => [key, colourWeek(week, palkit)]));
}

/** A lesson day as the Lock Screen card and the widgets take it. */
function cardLessons(day: SchoolDay) {
  return day.agenda.map(({ start, end, title, code, room }) => ({ start, end, title, code, room }));
}

/**
 * The Tänään tab: one school day, with the rest of Wilma a tap away in the
 * navigation bar. The day is the point of the tab — most visits are "what do
 * I have next, and where" — so it gets the whole screen and everything else
 * moves out of it: on iOS into the "Wilma ⌄" dropdown at the bar's leading
 * end (`WilmaMenu`, given by the tab's layout), on Android behind the ⋮
 * button, which opens the `/wilma/more` page. Unread messages are a badge on
 * the speech bubbles at the trailing end.
 *
 * Over the timetable sits one card saying what matters now and which friends
 * are in it (`TodayCard`), and the lessons carry the same friends' faces.
 *
 * Opens on today, or on the next school day once today's lessons are over.
 * The Lock Screen card, the widgets and the shared timetable are fed from
 * that day on every load, whichever day the user then swipes to.
 */
export function WilmaHome({ onLogout }: { onLogout: () => void }) {
  const theme = useTheme();

  const [weeks, setWeeks] = useState<Record<string, SchoolWeek>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setModeState] = useState<ViewMode>("day");
  useEffect(() => {
    void loadTimetableView().then((saved) => {
      if (saved) setModeState(saved);
    });
  }, []);
  const setMode = useCallback((next: ViewMode) => {
    setModeState(next);
    saveTimetableView(next);
  }, []);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Keyed by the week that failed, so a later fetch of that same week that
  // succeeds (a retry, or the next pass of the visible-days effect) clears
  // it, while another week arriving does not hide a failure still on screen.
  const [weekError, setWeekError] = useState<{ key: string; message: string } | null>(null);

  const [clock, setClock] = useState(nowClock);
  useWhileVisible(
    useCallback(() => {
      setClock(nowClock());
      const id = setInterval(() => setClock(nowClock()), 30_000);
      return () => clearInterval(id);
    }, []),
  );

  // Read by `load` without making it depend on the selection, which would
  // re-run the focus effect on every day change.
  const selectedRef = useRef<string | null>(null);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const handleFailure = useCallback(
    (failure: unknown, operation: string): string | null => {
      const message = failure instanceof Error ? failure.message : String(failure);
      // The client's auth error carries the server's message, which need not
      // say UNAUTHENTICATED, so its name is the reliable sign.
      if (isWilmaSessionExpired(failure) || message.includes("UNAUTHENTICATED")) {
        // The token is gone and the client's own re-login failed.
        void clearSession();
        onLogout();
        return null;
      }
      if (isNetworkError(message) || isTransientNetworkError(failure)) {
        return "Yhteys Wilmaan ei toimi. Yritä uudelleen.";
      }
      reportHandledError(failure, { area: "wilma_home", operation });
      return "Lukujärjestyksen lataus epäonnistui.";
    },
    [onLogout],
  );

  // Bumped by every `load`, which replaces the whole map of weeks. A week
  // fetch started before it may have been served from the cache, and must not
  // write that older copy over the week the load has just refreshed.
  const loadGeneration = useRef(0);

  // Whether to ask about sharing the coming weeks too (`ShareAheadCard`).
  // Checked on every return to the tab, as the settings can answer it as well.
  const [askAhead, setAskAhead] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      // Not asked when the answer cannot be read: it will be next time.
      getScheduleAhead()
        .then((ahead) => active && setAskAhead(ahead === "unasked"))
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  // The palkit colour the lessons and come by a request of their own, so a
  // slow answer never holds the timetable back: a week shows in the plain
  // lesson colour and is coloured when they arrive. Best effort: a failure
  // leaves whatever colours there were.
  const palkitRef = useRef<Map<string, number> | null>(null);
  const loadPalkit = useCallback(async (options?: { forceRefresh?: boolean }) => {
    const palkit = await fetchPalkit(options).catch(() => null);
    if (!palkit) return;
    palkitRef.current = palkit;
    setWeeks((current) => colourWeeks(current, palkit));
  }, []);

  // Whether the Lock Screen card is showing, so the button that starts it is
  // offered only when it is not. `null` when this build cannot tell.
  const [cardRunning, setCardRunning] = useState<boolean | null>(() => isLessonActivityRunning());
  const checkCard = useCallback(() => {
    void isLessonCardShowing().then(setCardRunning);
  }, []);

  const load = useCallback(
    async (refresh = false) => {
      loadGeneration.current += 1;
      if (!refresh) setLoading(true);
      setError(null);
      setWeekError(null);
      const options = { forceRefresh: refresh };
      void loadPalkit(options);
      try {
        const now = new Date();
        const active = getActiveSchoolDay(now);
        const loaded: Record<string, SchoolWeek> = {};
        const weekOf = async (date: Date) => {
          const key = mondayISO(date);
          loaded[key] ??= await fetchSchoolWeek(getMondayOfWeek(0, date), options);
          return loaded[key];
        };
        const dayOf = async (date: Date) =>
          (await weekOf(date)).days.find((d) => d.iso === formatLocalISO(date)) ?? null;

        let cardDay = await dayOf(active);
        const isSchoolDayToday = active.toDateString() === now.toDateString();
        if (
          isSchoolDayToday &&
          showNextSchoolDay(cardDay?.agenda.map((l) => l.end) ?? [], nowClock())
        ) {
          cardDay = await dayOf(getNextSchoolDay(now));
        }

        // A pull to refresh keeps the day being looked at, and reloads its
        // week too if that is not the one already fetched.
        const keep = refresh ? selectedRef.current : null;
        const keepDate = keep ? parseLocalISO(keep) : null;
        if (keepDate) await weekOf(keepDate);

        setWeeks(colourWeeks(loaded, palkitRef.current));
        setSelected(keep ?? cardDay?.iso ?? formatLocalISO(active));

        if (cardDay) {
          const day = cardDay;
          // Neither may hold up the list: they only mirror what it shows.
          void syncLessonLiveActivity({ lessons: cardLessons(day), lunch: day.lunch, dayISO: day.iso })
            .catch((failure) =>
              reportHandledError(failure, { area: "live_activity", operation: "sync_today", level: "warning" }),
            )
            // Only now has the load started or ended the card.
            .then(checkCard);
          void updateWidgetDay({ lessons: cardLessons(day), lunch: day.lunch, dayISO: day.iso }).catch((failure) =>
            reportHandledError(failure, { area: "home_widget", operation: "sync_day", level: "warning" }),
          );
        }
        // The shared timetable is built from the current calendar month, as
        // the old dashboard did, so a weekend's look ahead to next week does
        // not leave this week's snapshot out. Asked for by the month's own
        // date, as `fetchSchoolWeek` asks for it, so the two share one cache
        // entry: the server's default is the same month, but under a key of
        // its own, which fetched it twice on every load.
        void fetchSchedule(`1.${now.getMonth() + 1}.${now.getFullYear()}`, options)
          .then((data) => syncSharedWeeklySchedule(data.schedule))
          // After this week's, which matters most and must not wait for it.
          .then((shared) => (shared ? shareWeeksAhead(options) : undefined))
          .catch((failure) => {
            if (!isTransientNetworkError(failure)) {
              reportHandledError(failure, {
                area: "shared_schedule",
                operation: "sync_weeks",
                level: "warning",
              });
            }
          });
      } catch (failure) {
        const message = handleFailure(failure, "load_day");
        if (message) setError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }

      // The badge loads on its own: it falls back to nothing on failure and
      // is not worth holding the day back for.
      void fetchUnreadMessageCount(options).then(setUnreadCount);
    },
    [handleFailure, loadPalkit, checkCard],
  );

  // Loaded once, then on pull to refresh — and again when the tab is shown
  // or the app is brought back on a later day, so it never opens on
  // yesterday. Focus alone misses the second: a tab left open overnight stays
  // focused, so the app coming back to the foreground is checked as well.
  const loadedOn = useRef<string | null>(null);
  const loadIfNewDay = useCallback(() => {
    const today = formatLocalISO(new Date());
    if (loadedOn.current === today) return false;
    loadedOn.current = today;
    void load();
    return true;
  }, [load]);
  useFocusEffect(
    useCallback(() => {
      // The badge is refreshed on every return to the tab, not once a day,
      // so reading the messages clears it. Opening a message drops the cached
      // inbox (see `fetchMessage`), so this sees the change.
      if (!loadIfNewDay()) void fetchUnreadMessageCount().then(setUnreadCount);
    }, [loadIfNewDay]),
  );

  // Through a ref, as the friends' hook needs the days worked out below.
  const refreshFriendsRef = useRef<() => void>(() => undefined);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    refreshFriendsRef.current();
    void load(true);
  }, [load]);

  const selectedDate = selected ? parseLocalISO(selected) : null;
  const week = selectedDate ? weeks[mondayISO(selectedDate)] : undefined;
  const day = week?.days.find((d) => d.iso === selected) ?? null;

  // Weeks on their way, so scrolling back and forth does not ask for the
  // same week twice.
  const [inFlight] = useState(() => new Set<string>());

  const ensureWeek = useCallback(
    (date: Date, reportFailure: boolean) => {
      const key = mondayISO(date);
      if (weeks[key] || inFlight.has(key)) return;
      inFlight.add(key);
      // Still without the palkit: the first request failed, or is on its way,
      // in which case the client shares it.
      if (!palkitRef.current) void loadPalkit();
      const generation = loadGeneration.current;
      fetchSchoolWeek(getMondayOfWeek(0, date))
        .then((loaded) => {
          setWeeks((current) =>
            // A load since this began has its own copy, which is newer. Taken
            // anyway when the load did not fetch this week, or it would be
            // left out until something else asked for it.
            current[key] && generation !== loadGeneration.current
              ? current
              : { ...current, [key]: colourWeek(loaded, palkitRef.current) },
          );
          setWeekError((current) => (current?.key === key ? null : current));
        })
        .catch((failure) => {
          if (!reportFailure) return;
          const message = handleFailure(failure, "load_week");
          if (message) setWeekError({ key, message });
        })
        .finally(() => inFlight.delete(key));
    },
    [weeks, inFlight, handleFailure, loadPalkit],
  );

  const goTo = useCallback(
    (date: Date) => {
      tickSelection();
      setSelected(formatLocalISO(date));
      setWeekError(null);
      ensureWeek(date, true);
    },
    [ensureWeek],
  );

  // Every day the current view shows, and the weeks they need — with the
  // week either side fetched ahead, so a column scrolled into view already
  // has its lessons instead of sitting empty while they load.
  //
  // A failure is shown only for the days on screen. Their columns would
  // otherwise spin with no end and no way to retry, as a swipe settles
  // through `setSelected` rather than `goTo`; a week ahead that fails is
  // fetched again when it comes into view.
  const visible = useMemo(() => (selected ? visibleDays(selected, mode) : []), [selected, mode]);
  useEffect(() => {
    if (!visible.length) return;
    for (const iso of visible) {
      const date = parseLocalISO(iso);
      if (date) ensureWeek(date, true);
    }
    for (const iso of [pageDays(visible[0], "week", -1), pageDays(visible[visible.length - 1], "week", 1)]) {
      const date = parseLocalISO(iso);
      if (date) ensureWeek(date, false);
    }
  }, [visible, ensureWeek]);
  const dayFor = useCallback(
    (iso: string) => {
      const date = parseLocalISO(iso);
      return date ? weeks[mondayISO(date)]?.days.find((d) => d.iso === iso) : undefined;
    },
    [weeks],
  );
  // The card looks ahead to the next day with lessons, which after a holiday
  // is weeks away. Wilma answers a month at a time and the client keeps the
  // answer, so this is seldom more than one request.
  const loaded = !loading && selected !== null;
  const calendarToday = formatLocalISO(new Date());
  useEffect(() => {
    if (!loaded) return;
    for (let week = 0; week <= CARD_WEEKS_AHEAD; week++) {
      ensureWeek(getMondayOfWeek(week, parseLocalISO(calendarToday) ?? new Date()), false);
    }
  }, [loaded, calendarToday, ensureWeek]);

  const cardDayFor = useCallback(
    (iso: string): CardDay | undefined => {
      const found = dayFor(iso);
      return (
        found && {
          iso,
          agenda: found.agenda,
          lunch: found.lunch ? { start: found.lunch.startTime, end: found.lunch.endTime } : null,
        }
      );
    },
    [dayFor],
  );
  // The days whose friends are wanted: the ones on screen, today, and the day
  // the card may be about, found first without any friends. Whole weeks of
  // them, so a day swiped to already has its faces.
  const cardISO = useMemo(
    () =>
      todayCard({ todayISO: calendarToday, now: clock, dayFor: cardDayFor, friendsOn: () => [] })?.iso ?? null,
    [calendarToday, clock, cardDayFor],
  );
  const friendDays = useMemo(
    () => [
      ...new Set([...visible, calendarToday, ...(cardISO ? [cardISO] : [])].flatMap((iso) => visibleDays(iso, "week"))),
    ],
    [visible, calendarToday, cardISO],
  );
  const { hasFriends, friendsOn, refresh: refreshFriends } = useFriendsOnTimetable(friendDays);
  useEffect(() => {
    refreshFriendsRef.current = refreshFriends;
  }, [refreshFriends]);
  const card = useMemo(
    () => todayCard({ todayISO: calendarToday, now: clock, dayFor: cardDayFor, friendsOn }),
    [calendarToday, clock, cardDayFor, friendsOn],
  );
  // Only with the day it speaks of on screen: a countdown to today's lesson
  // means nothing over next Thursday.
  const showCard = card !== null && (visible.includes(card.iso) || visible.includes(calendarToday));

  // Stable, so the grid's columns are not all redrawn on every change here.
  const showDay = useCallback(
    (iso: string) => {
      const date = parseLocalISO(iso);
      if (date) ensureWeek(date, false);
    },
    [ensureWeek],
  );
  const openDay = useCallback(
    (iso: string) => {
      const date = parseLocalISO(iso);
      if (!date) return;
      setMode("day");
      goTo(date);
    },
    [setMode, goTo],
  );

  // A lesson opened from Google Calendar names its day. Taken once the first
  // load is done, which would otherwise choose the day itself.
  const { paiva } = useLocalSearchParams<{ paiva?: string }>();
  useEffect(() => {
    if (!paiva || !loaded) return;
    router.setParams({ paiva: "" });
    openDay(paiva);
  }, [paiva, loaded, openDay]);

  const [startingCard, setStartingCard] = useState(false);
  // One subscription for the screen's life, read through a ref, rather than
  // a new one each time a week arrives.
  const loadIfNewDayRef = useRef(loadIfNewDay);
  useEffect(() => {
    loadIfNewDayRef.current = loadIfNewDay;
  }, [loadIfNewDay]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      checkCard();
      loadIfNewDayRef.current();
    });
    return () => subscription.remove();
  }, [checkCard]);

  const cardInput = day ? { lessons: cardLessons(day), lunch: day.lunch, dayISO: day.iso } : null;
  const offerCard =
    cardInput !== null &&
    cardInput.lessons.length > 0 && cardRunning !== true && isLiveActivityAvailable() && lessonCardHasContent(cardInput);

  const startCard = async () => {
    if (!cardInput || startingCard) return;
    setStartingCard(true);
    try {
      if (!(await ensureCardNotifications())) return;
      const started = await startLessonLiveActivityNow(cardInput);
      setCardRunning(started);
      if (!started) {
        Alert.alert(
          "Kortti ei käynnistynyt",
          Platform.OS === "android"
            ? "Tarkista puhelimen asetuksista, että OtaMapsille on sallittu ilmoitukset."
            : "Tarkista iPhonen asetuksista, että OtaMapsille on sallittu Live Activities -toiminnot.",
        );
      } else {
        void offerExactAlarms();
      }
    } catch (failure) {
      reportHandledError(failure, { area: "live_activity", operation: "start_on_request", level: "warning" });
    } finally {
      setStartingCard(false);
    }
  };

  const unread = unreadCount ?? 0;
  const today = new Date();
  const todayISO = formatLocalISO(today);
  const firstShown = visible.length ? parseLocalISO(visible[0]) : null;
  const lastShown = visible.length ? parseLocalISO(visible[visible.length - 1]) : null;
  const title = (() => {
    if (!selectedDate || !firstShown || !lastShown) return "Wilma";
    if (mode === "week") return `Viikko ${getISOWeekNumber(firstShown)}`;
    if (mode === "three") return `${shortDateLabel(firstShown)}–${shortDateLabel(lastShown)}`;
    return titleFor(selectedDate, today);
  })();
  const dateLine = (() => {
    if (!selectedDate || !firstShown || !lastShown) return "";
    if (mode === "week") return `${shortDateLabel(firstShown)}–${shortDateLabel(lastShown)}`;
    if (mode === "three") {
      const first = getISOWeekNumber(firstShown);
      const last = getISOWeekNumber(lastShown);
      return first === last ? `viikko ${first}` : `viikot ${first}–${last}`;
    }
    return `${weekdayLabel(selectedDate)} ${shortDateLabel(selectedDate)} · viikko ${getISOWeekNumber(selectedDate)}`;
  })();
  const baseHeader = useNativeHeader({
    title,
    back: false,
  });

  // Back to today, from wherever the timetable has been scrolled to. Shown
  // only while today is off screen, as Calendar's Today button is pointless
  // on the day it would go to.
  const showToday = !loading && selected !== null && !visible.includes(todayISO);
  const goToday = useCallback(() => goTo(new Date()), [goTo]);

  const header = useMemo(() => {
    const openMessages = () => router.push("/wilma/messages");
    if (Platform.OS === "ios") {
      return {
        ...baseHeader,
        // The "Wilma ⌄" dropdown at the leading end comes from the tab's
        // layout, through `useNativeHeader`; messages keep the trailing end.
        // Listed left to right: Tänään (when shown), then messages.
        unstable_headerRightItems: () => [
          ...(showToday
            ? [
                {
                  type: "button" as const,
                  label: "Tänään",
                  tintColor: theme.accent,
                  onPress: goToday,
                  accessibilityLabel: "Siirry tähän päivään",
                },
              ]
            : []),
          {
            type: "button" as const,
            label: "",
            // Speech bubbles rather than an envelope: an envelope read as
            // "write an email", where this opens the conversations in Wilma.
            icon: { type: "sfSymbol" as const, name: "bubble.left.and.bubble.right" as const },
            tintColor: theme.text,
            onPress: openMessages,
            accessibilityLabel: unread > 0 ? `Viestit, ${unread} lukematonta` : "Viestit",
            ...(unread > 0 ? { badge: { value: String(unread), style: { backgroundColor: theme.accent } } } : {}),
          },
        ],
      };
    }
    // Android has no bar menu: the same button opens a page of the same
    // destinations, and the unread count is drawn as a small pill.
    return {
      ...baseHeader,
      headerRight: () => (
        <View style={styles.androidActions}>
          {showToday ? (
            <Pressable
              onPress={goToday}
              accessibilityRole="button"
              accessibilityLabel="Siirry tähän päivään"
              hitSlop={8}
              inBar
              rippleRadius={32}
            >
              <AppText variant="rowTitle" color="accent" style={fonts.medium}>
                Tänään
              </AppText>
            </Pressable>
          ) : null}
          <Pressable
            onPress={openMessages}
            accessibilityRole="button"
            accessibilityLabel={unread > 0 ? `Viestit, ${unread} lukematonta` : "Viestit"}
            hitSlop={8}
            inBar
          >
            <PlatformSymbol ios="bubble.left.and.bubble.right" android="forum" size={24} tintColor={theme.text} />
            {unread > 0 ? (
              <View style={[styles.androidBadge, { backgroundColor: theme.accent }]}>
                <AppText variant="caption" style={styles.androidBadgeText}>
                  {unread > 99 ? "99+" : unread}
                </AppText>
              </View>
            ) : null}
          </Pressable>
          <Pressable
            onPress={() => router.push("/wilma/more")}
            accessibilityRole="button"
            accessibilityLabel="Lisää Wilmasta"
            hitSlop={8}
            inBar
          >
            <PlatformSymbol ios="ellipsis" android="more_vert" size={24} tintColor={theme.text} />
          </Pressable>
        </View>
      ),
    };
  }, [baseHeader, theme, unread, showToday, goToday]);

  const listHeader = selectedDate ? (
    <View style={styles.listHeader}>
      <OfflineNotice />
      {showCard ? <TodayCard card={card} hasFriends={hasFriends} /> : null}
      {askAhead ? <ShareAheadCard onAnswered={() => setAskAhead(false)} /> : null}
      <View style={styles.dateRow}>
        <AppText variant="meta" color="textMuted" numberOfLines={1} style={styles.dateLine}>
          {dateLine}
        </AppText>
        <SegmentedControl options={VIEW_OPTIONS} value={mode} onChange={setMode} style={styles.viewSwitch} />
      </View>
      {mode === "day" ? (
        <DateStrip
          selected={selectedDate}
          todayISO={todayISO}
          weeks={weeks}
          onSelect={goTo}
          onShowWeek={(date) => ensureWeek(date, false)}
        />
      ) : null}
      <TimeGrid
        mode={mode}
        selectedISO={visible[0] ?? selected ?? todayISO}
        todayISO={todayISO}
        clock={clock}
        dayFor={dayFor}
        version={weeks}
        onSettle={setSelected}
        onShowDay={showDay}
        onOpenDay={openDay}
        friendsOn={friendsOn}
      />
      {Platform.OS === "ios" && !IOS_BAR_BADGE && unread > 0 ? (
        <View style={styles.chips}>
          <Chip label="Uudet viestit" count={unread} path="/wilma/messages" />
        </View>
      ) : null}
    </View>
  ) : null;

  const blocking = (() => {
    if (loading) return <StateView loading />;
    if (error || weekError) {
      return (
        <StateView
          icon="error-outline"
          message={error ?? weekError?.message ?? undefined}
          actionLabel="Yritä uudelleen"
          onAction={() => {
            if (error || !selectedDate) {
              void load();
              return;
            }
            // Every week on screen, not only the selected day's: in the
            // three-day view the failed week may be the second one.
            setWeekError(null);
            for (const iso of visible) {
              const date = parseLocalISO(iso);
              if (date) ensureWeek(date, true);
            }
          }}
        />
      );
    }
    return null;
  })();

  return (
    <>
      <Stack.Screen options={header} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        {blocking ?? listHeader}
        {!blocking && mode === "day" && offerCard ? (
          <StartCardButton onPress={() => void startCard()} busy={startingCard} />
        ) : null}
      </ScrollView>
    </>
  );
}

/** How far back and ahead the date strip runs from today, in weeks. */
const STRIP_WEEKS_BACK = 12;
const STRIP_WEEKS_AHEAD = 30;
const STRIP_CELL_WIDTH = 52;
/** A constant: FlatList throws if this changes identity after mount. */
const STRIP_VIEWABILITY = { itemVisiblePercentThreshold: 50 };

/** Every day the strip offers, Monday to Sunday, oldest first. */
function stripDays(today: Date): Date[] {
  const days: Date[] = [];
  for (let week = -STRIP_WEEKS_BACK; week <= STRIP_WEEKS_AHEAD; week++) {
    const monday = getMondayOfWeek(week, today);
    for (let index = 0; index < 7; index++) {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      days.push(date);
    }
  }
  return days;
}

/**
 * The days as one sideways-scrolling row, the selected one kept in the
 * middle. A line before each Monday shows where one week ends and the next
 * begins.
 *
 * Exam dots appear as each week's timetable arrives: weeks are fetched as
 * they scroll into view, not all at once.
 */
function DateStrip({
  selected,
  todayISO,
  weeks,
  onSelect,
  onShowWeek,
}: {
  selected: Date;
  todayISO: string;
  weeks: Record<string, SchoolWeek>;
  onSelect: (date: Date) => void;
  onShowWeek: (date: Date) => void;
}) {
  const days = useMemo(() => stripDays(parseLocalISO(todayISO) ?? new Date()), [todayISO]);
  const selectedISO = formatLocalISO(selected);
  const selectedIndex = days.findIndex((date) => formatLocalISO(date) === selectedISO);
  const listRef = useRef<GHFlatList<Date>>(null);

  useEffect(() => {
    if (selectedIndex < 0) return;
    listRef.current?.scrollToIndex({ index: selectedIndex, viewPosition: 0.5, animated: true });
  }, [selectedIndex]);

  // The days with an exam, worked out once per change of weeks rather than
  // by every cell on every render.
  const examDays = useMemo(() => {
    const found = new Set<string>();
    for (const week of Object.values(weeks)) {
      for (const day of week.days) if (day.exams.length) found.add(day.iso);
    }
    return found;
  }, [weeks]);
  // Read through a ref so the cells' memo holds: `onSelect` changes identity
  // whenever a week arrives.
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);
  const select = useCallback((date: Date) => onSelectRef.current(date), []);

  const onShowWeekRef = useRef(onShowWeek);
  // Stable for the list's lifetime: FlatList throws if this callback is
  // swapped after mount, so it reads the latest handler through the ref.
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ViewToken<Date>[] }) => {
    const mondays = new Set<string>();
    for (const { item } of viewableItems) {
      const key = mondayISO(item);
      if (mondays.has(key)) continue;
      mondays.add(key);
      onShowWeekRef.current(item);
    }
  }, []);
  useEffect(() => {
    onShowWeekRef.current = onShowWeek;
  }, [onShowWeek]);

  return (
    <GHFlatList
      ref={listRef}
      horizontal
      data={days}
      keyExtractor={(date) => formatLocalISO(date)}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.strip}
      initialScrollIndex={Math.max(0, selectedIndex)}
      getItemLayout={(_, index) => ({ length: STRIP_CELL_WIDTH, offset: STRIP_CELL_WIDTH * index, index })}
      onViewableItemsChanged={onViewable}
      viewabilityConfig={STRIP_VIEWABILITY}
      // Rendered a few screens either way only: the strip spans most of a
      // school year, and nobody flicks through all of it at once.
      initialNumToRender={15}
      windowSize={5}
      // Each cell is memoised on plain values, so the clock tick, a week
      // arriving or the unread count redraws only the cells that changed.
      renderItem={({ item: date }) => {
        const iso = formatLocalISO(date);
        return (
          <StripCell
            date={date}
            isSelected={iso === selectedISO}
            isToday={iso === todayISO}
            hasExam={examDays.has(iso)}
            onSelect={select}
          />
        );
      }}
    />
  );
}

const StripCell = memo(function StripCell({
  date,
  isSelected,
  isToday,
  hasExam,
  onSelect,
}: {
  date: Date;
  isSelected: boolean;
  isToday: boolean;
  hasExam: boolean;
  onSelect: (date: Date) => void;
}) {
  const theme = useTheme();
  const isMonday = date.getDay() === 1;
  const isWeekend = date.getDay() === 0 || date.getDay() === 6;
  return (
    <Pressable
      onPress={() => onSelect(date)}
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={`${weekdayLabel(date)} ${shortDateLabel(date)}${hasExam ? ", koe" : ""}`}
      // The same wash as the grid's weekend columns.
      style={[styles.stripDay, isWeekend && { backgroundColor: theme.offDay }]}
    >
      {isMonday ? <View style={[styles.weekGap, { backgroundColor: theme.border }]} /> : null}
      <AppText variant="caption" color={isToday ? "accent" : isWeekend ? "textFaint" : "textMuted"}>
        {WEEKDAY_SHORT[date.getDay()]}
      </AppText>
      {/* `collapsable` here and on the dot below: Android leaves out a view
          with nothing to draw, and one that gets its colour later comes back
          without its round corners — the marker was a square on every day but
          the first. */}
      <View
        collapsable={false}
        style={[
          styles.stripDate,
          isSelected && { backgroundColor: isToday ? theme.accent : theme.text },
        ]}
      >
        <AppText
          variant="rowTitle"
          style={{
            color: isSelected ? theme.card : isToday ? theme.accent : isWeekend ? theme.textMuted : theme.text,
            ...(isSelected || isToday ? fonts.semiBold : fonts.regular),
          }}
        >
          {date.getDate()}
        </AppText>
      </View>
      <View collapsable={false} style={[styles.examDot, hasExam && { backgroundColor: theme.accent }]} />
    </Pressable>
  );
});

/** Unread messages, on iOS before 26 where the bar has no badge. */
function Chip({ label, count, path }: { label: string; count: number; path: string }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push(path as never)}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${count}`}
      style={({ pressed }) => [styles.chip, { backgroundColor: theme.accentTint }, pressed && styles.pressed]}
    >
      <AppText variant="meta" color="accent" style={fonts.medium}>
        {label}
      </AppText>
      <View style={[styles.chipCount, { backgroundColor: theme.accent }]}>
        <AppText variant="caption" style={styles.chipCountText}>
          {count}
        </AppText>
      </View>
    </Pressable>
  );
}

function StartCardButton({ onPress, busy }: { onPress: () => void; busy: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy }}
      accessibilityLabel="Näytä tunti lukitusnäytöllä"
      style={({ pressed }) => [
        styles.startCard,
        { backgroundColor: theme.accentTint },
        (pressed || busy) && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={theme.accent} />
      ) : (
        <>
          <PlatformSymbol ios="lock.iphone" android="lock" size={17} tintColor={theme.accent} />
          <AppText variant="rowTitle" color="accent">
            Näytä tunti lukitusnäytöllä
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 32 },
  listHeader: { paddingBottom: 12 },
  dateRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, marginBottom: 10 },
  dateLine: { flex: 1 },
  // The shared control pads itself for a full-width row; here it sits at
  // the row's end, flush with the content's right edge.
  viewSwitch: { width: 200, paddingHorizontal: 0, paddingVertical: 0 },
  strip: { paddingHorizontal: 8 },
  stripDay: { width: STRIP_CELL_WIDTH, alignItems: "center", gap: 4, paddingVertical: 4 },
  weekGap: { position: "absolute", left: 0, top: 10, bottom: 10, width: StyleSheet.hairlineWidth },
  stripDate: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  examDot: { width: 5, height: 5, borderRadius: radii.pill },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, marginTop: 12 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  chipCount: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  chipCountText: { color: colors.textOnDark, ...fonts.semiBold },
  startCard: {
    marginHorizontal: 16,
    marginTop: 16,
    minHeight: 48,
    borderRadius: radii.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  pressed: { opacity: 0.7 },
  androidActions: { flexDirection: "row", alignItems: "center", gap: 20 },
  androidBadge: {
    position: "absolute",
    top: -6,
    right: -10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  androidBadgeText: { color: colors.textOnDark, fontSize: 11, lineHeight: 14, ...fonts.semiBold },
});
