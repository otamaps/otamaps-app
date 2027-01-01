import { FriendFaces } from "@/components/friends/FriendFaces";
import { PlatformSymbol } from "@/components/PlatformSymbol";
import { sheetChrome, sheetShadow } from "@/components/sheets/sheetTheme";
import { AppText, Pressable, Row, Surface, useTheme } from "@/components/ui";
import { radii } from "@/constants/theme";
import { fonts } from "@/constants/typography";
import { isTransientNetworkError } from "@/lib/networkErrors";
import { reportHandledError } from "@/lib/sentry";
import { type FriendDay, firstNames, friendsInLesson } from "@/lib/todayCardCore";
import { type AgendaRow, finnishClock, minutesOf, roomBadge } from "@/lib/wilma/dayAgendaCore";
import type { Exam, WilmaCourse } from "@/lib/wilma/graphqlClient";
import { fetchLessonCourses, fetchLessonPeople, type LessonPeople } from "@/lib/wilma/lessonDetails";
import { courseForLesson, examFor, homeworkFor, personNamed } from "@/lib/wilma/lessonDetailsCore";
import { parseLocalISO, shortDateLabel, weekdayLabel } from "@/lib/wilma/scheduleDates";
import { isWilmaSessionExpired } from "@/lib/wilma/wilmaErrors";
import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from "react-native";

export type LessonRow = Extract<AgendaRow, { kind: "lesson" }>;
export type OpenedLesson = { iso: string; row: LessonRow };

/** How much of the screen a long lesson may take before it scrolls. */
const MAX_HEIGHT = 0.8;

/** "to 7.1." */
function dayText(iso: string): string {
  const date = parseLocalISO(iso);
  if (!date) return "";
  return `${weekdayLabel(date).slice(0, 2).toLocaleLowerCase("fi-FI")} ${shortDateLabel(date)}`;
}

/**
 * One lesson and everything the app knows about it: the room, the teacher,
 * the homework, the next exam and the friends in it. Each of those has a page
 * of its own elsewhere, and before this a tap on the lesson did nothing.
 *
 * The lesson is drawn from the timetable at once. The homework and the
 * teacher's details are asked for as the sheet opens and fill in under it, as
 * Wilma can take many seconds to answer.
 */
export function LessonSheet({
  opened,
  todayISO,
  clock,
  friends,
  exams,
  onClosed,
}: {
  opened: OpenedLesson | null;
  todayISO: string;
  clock: string;
  /** Friends with lessons shared for the lesson's day. */
  friends: FriendDay[];
  /** The exams of the weeks loaded so far. */
  exams: Exam[];
  onClosed: () => void;
}) {
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const sheetRef = useRef<BottomSheetModal>(null);

  // `null` while on the way; "failed" is said, as no homework at all would
  // read as having none.
  const [courses, setCourses] = useState<WilmaCourse[] | "failed" | null>(null);
  const [people, setPeople] = useState<LessonPeople | null>(null);

  const load = useCallback(() => {
    let gone = false;
    setCourses((current) => (current === "failed" ? null : current));
    fetchLessonCourses()
      .then((found) => {
        if (!gone) setCourses(found);
      })
      .catch((error) => {
        // What an earlier lesson showed is kept over a failed reload.
        if (!gone) setCourses((current) => (Array.isArray(current) ? current : "failed"));
        if (!isTransientNetworkError(error) && !isWilmaSessionExpired(error)) {
          reportHandledError(error, { area: "wilma_home", operation: "lesson_homework", level: "warning" });
        }
      });
    void fetchLessonPeople().then((found) => {
      if (!gone) setPeople(found);
    });
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    if (!opened) return;
    sheetRef.current?.present();
    return load();
  }, [opened, load]);

  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.3} />
    ),
    [],
  );

  /** Closes first: the sheet lies over the page it leads to, and would hide it. */
  const leave = (go: () => void) => {
    sheetRef.current?.dismiss();
    go();
  };

  return (
    <BottomSheetModal
      ref={sheetRef}
      // As tall as the lesson has things to say, which is seldom much.
      enableDynamicSizing
      maxDynamicContentSize={height * MAX_HEIGHT}
      enablePanDownToClose
      backdropComponent={backdrop}
      onDismiss={onClosed}
      style={sheetShadow}
      {...sheetChrome(theme.isDark)}
    >
      <BottomSheetScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {opened ? (
          <LessonDetails
            opened={opened}
            now={opened.iso === todayISO ? clock : null}
            friends={friends}
            exams={exams}
            courses={courses}
            people={people}
            onRetry={load}
            leave={leave}
          />
        ) : null}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

function LessonDetails({
  opened: { iso, row },
  now,
  friends,
  exams,
  courses,
  people,
  onRetry,
  leave,
}: {
  opened: OpenedLesson;
  /** The time, for a lesson of today. */
  now: string | null;
  friends: FriendDay[];
  exams: Exam[];
  courses: WilmaCourse[] | "failed" | null;
  people: LessonPeople | null;
  onRetry: () => void;
  leave: (go: () => void) => void;
}) {
  const theme = useTheme();
  const course = useMemo(
    () => (Array.isArray(courses) ? courseForLesson(courses, row.code) : null),
    [courses, row.code],
  );
  const homework = course ? homeworkFor(course, iso) : null;
  const exam = examFor(course, exams, row.code, iso);
  const together = friendsInLesson(row, friends);

  const teachers = row.teacher.split(", ").filter(Boolean);
  const known = teachers.map((name) => ({ name, person: personNamed(people?.people ?? [], name) }));
  const only = known.length === 1 ? known[0].person : null;

  const start = minutesOf(row.start);
  const end = minutesOf(row.end);
  const at = now === null ? null : minutesOf(now);
  const running = at !== null && at >= start && at < end;

  const showMap = () =>
    leave(() => router.navigate({ pathname: "/map", params: { roomQuery: row.room } }));
  const writeMessage = () =>
    leave(() => {
      // With two teachers, or one whose name Wilma writes another way in its
      // list of people, the student picks: your own teachers head that page.
      if (!only) {
        router.push("/wilma/recipients");
        return;
      }
      router.push({
        pathname: "/wilma/compose",
        params: {
          recipientId: String(only.id),
          schoolId: String(only.schoolId),
          name: only.name,
          code: only.code,
        },
      });
    });

  return (
    <>
      <View style={styles.head}>
        <AppText variant="heading3" accessibilityRole="header">
          {/* The code is how students name a lesson; the course's long title is left out. */}
          {row.code || row.title}
        </AppText>
        <AppText variant="bodySmall" color="textMuted">
          {`${dayText(iso)} klo ${finnishClock(row.start)}–${finnishClock(row.end)}`}
        </AppText>
      </View>

      {running && at !== null ? (
        <View style={styles.progress}>
          <View style={[styles.track, { backgroundColor: theme.border }]}>
            <View
              style={[styles.done, { backgroundColor: theme.accent, width: `${((at - start) / (end - start)) * 100}%` }]}
            />
          </View>
          <AppText variant="meta" color="textMuted">
            {`${end - at} min jäljellä`}
          </AppText>
        </View>
      ) : null}

      <View style={styles.actions}>
        {row.room ? (
          <Action
            primary
            ios="mappin.and.ellipse"
            android="location_on"
            label={roomBadge(row.room)}
            spoken={`Näytä ${roomBadge(row.room)} kartalla`}
            onPress={showMap}
          />
        ) : null}
        <Action
          ios="bubble.left"
          android="chat_bubble"
          label="Viesti"
          spoken="Kirjoita viesti opettajalle"
          onPress={writeMessage}
        />
      </View>

      {exam ? (
        <Surface title={`Koe ${dayText(exam.day)}`} style={styles.group}>
          <Row>
            <View style={styles.text}>
              {/* The heading has said it is an exam. */}
              {exam.title !== "Koe" || !exam.text ? <AppText variant="rowTitle">{exam.title}</AppText> : null}
              {exam.text ? <AppText variant="bodySmall">{exam.text}</AppText> : null}
            </View>
          </Row>
        </Surface>
      ) : null}

      {courses === null ? (
        <Surface title="Tehtävät" style={styles.group}>
          <Row>
            <ActivityIndicator size="small" color={theme.textMuted} />
            <AppText variant="bodySmall" color="textMuted" style={styles.text}>
              Haetaan tehtäviä…
            </AppText>
          </Row>
        </Surface>
      ) : courses === "failed" ? (
        <Surface title="Tehtävät" style={styles.group}>
          <Row onPress={onRetry} chevron={false}>
            <AppText variant="bodySmall" color="textMuted" style={styles.text}>
              Tehtäviä ei saatu ladattua. Yritä uudelleen.
            </AppText>
          </Row>
        </Surface>
      ) : homework ? (
        <Surface title={`Tehtävät ${dayText(homework.day)}`} style={styles.group}>
          {homework.items.map((item, index) => (
            <Row key={index}>
              <AppText variant="bodySmall" selectable style={styles.text}>
                {item}
              </AppText>
            </Row>
          ))}
        </Surface>
      ) : // Nothing is said of a lesson whose course was not found: "none" would
      // be a guess.
      course ? (
        <Surface title="Tehtävät" style={styles.group}>
          <Row>
            <AppText variant="bodySmall" color="textMuted" style={styles.text}>
              Ei merkittyjä tehtäviä.
            </AppText>
          </Row>
        </Surface>
      ) : null}

      {known.length || together.length || row.lunch ? (
        <Surface title="Tunnilla" style={styles.group}>
          {known.map(({ name, person }) => (
            <Row
              key={name}
              accessibilityLabel={`${name}, näytä lukujärjestys`}
              onPress={
                person && people?.schedules
                  ? () =>
                      leave(() =>
                        router.push({
                          pathname: "/wilma/teacher-schedule",
                          params: { teacherId: String(person.id), name: person.name, code: person.code },
                        }),
                      )
                  : undefined
              }
            >
              <PlatformSymbol ios="person" android="person" size={20} tintColor={theme.textSecondary} />
              <View style={styles.text}>
                <AppText variant="rowTitle">{name}</AppText>
                <AppText variant="meta" color="textMuted">
                  Opettaja
                </AppText>
              </View>
            </Row>
          ))}
          {together.length ? (
            <Row>
              <FriendFaces friends={together} size={26} ring={theme.card} />
              <AppText variant="rowTitle" style={styles.text}>
                {firstNames(together)}
              </AppText>
            </Row>
          ) : null}
          {row.lunch ? (
            <Row>
              <PlatformSymbol ios="fork.knife" android="restaurant" size={20} tintColor={theme.textSecondary} />
              <AppText variant="rowTitle" style={styles.text}>
                {`Lounas ${finnishClock(row.lunch.start)}–${finnishClock(row.lunch.end)}`}
              </AppText>
            </Row>
          ) : null}
        </Surface>
      ) : null}
    </>
  );
}

function Action({
  primary = false,
  ios,
  android,
  label,
  spoken,
  onPress,
}: {
  /** The one filled with the accent: finding the room is what the sheet is opened for. */
  primary?: boolean;
  ios: React.ComponentProps<typeof PlatformSymbol>["ios"];
  android: React.ComponentProps<typeof PlatformSymbol>["android"];
  label: string;
  spoken: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const ink = primary ? "#fff" : theme.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={({ pressed }) => [styles.action, { backgroundColor: primary ? theme.accent : theme.card }, pressed && styles.pressed]}
    >
      <PlatformSymbol ios={ios} android={android} size={18} tintColor={ink} />
      <AppText variant="rowTitle" numberOfLines={1} style={[styles.actionLabel, { color: ink }]}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Clear of the tab bar, which floats over the foot of the sheet.
  content: { paddingTop: 4, paddingBottom: 110 },
  head: { paddingHorizontal: 20, gap: 2 },
  progress: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, marginTop: 12 },
  track: { flex: 1, height: 5, borderRadius: radii.pill, overflow: "hidden" },
  done: { height: 5, borderRadius: radii.pill },
  actions: { flexDirection: "row", gap: 8, paddingHorizontal: 16, marginTop: 16 },
  action: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  actionLabel: { flexShrink: 1, ...fonts.semiBold },
  group: { borderRadius: radii.xl, borderCurve: "continuous" },
  text: { flex: 1, gap: 2 },
  pressed: { opacity: 0.6 },
});
