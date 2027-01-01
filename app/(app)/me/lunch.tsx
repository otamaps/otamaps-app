import {
  AppText,
  Row,
  SegmentedControl,
  StateView,
  Surface,
  useNativeHeader,
  useSelectorSwipe,
  useTheme,
} from "@/components/ui";
import {
  getLunchNudgeSettings,
  onLunchNudgeSettings,
  type LunchNudgeSettings,
} from "@/lib/lunchNudge";
import { dietMarks, type CanteenMenuMeal } from "@/lib/canteenMenuCore";
import { useSchoolMenus } from "@/lib/schoolMenus";
import { formatLocalISO, getMondayOfWeek, parseLocalISO, schoolDayLabel } from "@/lib/wilma/scheduleDates";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { GestureDetector } from "react-native-gesture-handler";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";

type Week = "this" | "next";

const WEEKS = [
  ["this", "Tämä viikko"],
  ["next", "Ensi viikko"],
] as const;

/** A notification names the day it is about, and may be opened days later. */
function firstWeek(date: string | undefined): Week {
  const day = date ? parseLocalISO(date) : null;
  if (day) return day < getMondayOfWeek(1) ? "this" : "next";
  // On a weekend this week's food has been eaten.
  return [0, 6].includes(new Date().getDay()) ? "next" : "this";
}

/** Each food has its own marks: a side can have milk in it where the main dish has none. */
function Dish({ meal, main }: { meal: CanteenMenuMeal; main: boolean }) {
  const diets = dietMarks(meal);
  return (
    <View style={styles.food}>
      <AppText
        variant={main ? "rowTitle" : "bodySmall"}
        color={main ? "text" : "textSecondary"}
        style={styles.text}
      >
        {meal.name}
      </AppText>
      {diets ? (
        <AppText variant="caption" color="textMuted" style={styles.diets}>
          {diets}
        </AppText>
      ) : null}
    </View>
  );
}

/** The school's food for this week and the next, with a bell for being told of it. */
export default function LunchScreen() {
  const theme = useTheme();
  const { date } = useLocalSearchParams<{ date?: string }>();
  const [week, setWeek] = useState<Week>(() => firstWeek(date));
  const { days: menus, failed, staleText, reload } = useSchoolMenus();
  const [refreshing, setRefreshing] = useState(false);
  const [settings, setSettings] = useState<LunchNudgeSettings | null>(null);

  useEffect(() => {
    void getLunchNudgeSettings().then(setSettings);
  }, []);

  // Changed on the page behind the bell, or in the question over this one.
  useEffect(() => onLunchNudgeSettings(setSettings), []);

  const notified = settings?.choice === "weekly" || settings?.choice === "daily";
  const header = useNativeHeader({
    title: "Kouluruoka",
    background: "page",
    // Elsewhere a sideways swipe changes the week.
    swipeBack: week === "this",
    action: {
      icon: "bell",
      androidIcon: "notifications_none",
      accessibilityLabel: `Ruoat ilmoituksena, ${notified ? "päällä" : "pois päältä"}`,
      onPress: () => router.push("/me/lunch-notifications" as never),
    },
  });
  const swipe = useSelectorSwipe(WEEKS, week, setWeek);
  const today = formatLocalISO(new Date());
  const nextMonday = formatLocalISO(getMondayOfWeek(1));
  const from = week === "this" ? formatLocalISO(getMondayOfWeek(0)) : nextMonday;
  const until = week === "this" ? nextMonday : formatLocalISO(getMondayOfWeek(2));
  const days = (menus ?? []).filter(({ date: day }) => day >= from && day < until);

  return (
    <>
      <Stack.Screen options={header} />
      <GestureDetector gesture={swipe}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void reload().finally(() => setRefreshing(false));
            }}
            tintColor={theme.accent}
          />
        }
      >
        <SegmentedControl value={week} onChange={setWeek} options={WEEKS} />
        {staleText && days.length ? (
          <AppText variant="meta" color="textMuted" style={styles.stale}>
            {staleText}
          </AppText>
        ) : null}
        {failed && days.length === 0 ? (
          <StateView
            icon="error-outline"
            message="Ruokalistaa ei saatu ladattua juuri nyt."
            actionLabel="Yritä uudelleen"
            onAction={() => void reload()}
          />
        ) : !menus ? (
          <StateView loading />
        ) : days.length === 0 ? (
          <StateView icon="restaurant-menu" message="Tälle viikolle ei ole ruokalistaa." />
        ) : (
          days.map((day) => {
            const parsed = parseLocalISO(day.date);
            const label = parsed ? schoolDayLabel(parsed) : day.date;
            return (
              <Surface key={day.date} title={day.date === today ? `Tänään, ${label}` : label}>
                {day.sections.map((section) => (
                  <Row key={section.title}>
                    <View style={styles.text}>
                      <AppText variant="meta" color="textMuted">
                        {/* The caterer's own title is long and has the serving times in it. */}
                        {/kasvis|vega/i.test(section.title) ? "Kasvis" : "Lounas"}
                      </AppText>
                      {section.meals.map((meal, order) => (
                        <Dish key={`${meal.name}-${order}`} meal={meal} main={order === 0} />
                      ))}
                    </View>
                  </Row>
                ))}
              </Surface>
            );
          })
        )}
      </ScrollView>
      </GestureDetector>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 40 },
  text: { flex: 1 },
  stale: { marginHorizontal: 20, marginTop: 12 },
  food: { flexDirection: "row", alignItems: "baseline", gap: 12, marginTop: 2 },
  diets: { maxWidth: "35%", textAlign: "right" },
});
