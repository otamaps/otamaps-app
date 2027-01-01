import { AppText, Row, StateView, Surface, useNativeHeader, useTheme } from "@/components/ui";
import {
  getAdminStats,
  getLiveStats,
  type AdminStats,
  type LiveStats,
} from "@/lib/adminStats";
import { isTransientNetworkError } from "@/lib/networkErrors";
import { reportHandledError } from "@/lib/sentry";
import { parseLocalISO } from "@/lib/wilma/scheduleDates";
import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";

const CHART_HEIGHT = 120;

const number = (value: number) => value.toLocaleString("fi-FI");

function dayLabel(day: string, weekday = false): string {
  return (
    parseLocalISO(day)?.toLocaleDateString("fi-FI", {
      day: "numeric",
      month: "numeric",
      ...(weekday && { weekday: "short" }),
    }) ?? day
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.figure} accessible>
      <AppText variant="heading2">{number(value)}</AppText>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Row>
      <AppText variant="body" style={styles.label}>
        {label}
      </AppText>
      <AppText variant="body" color="textMuted">
        {value}
      </AppText>
    </Row>
  );
}

/** One bar per day. A tap on a day tells its number. */
function DailyUsers({ days }: { days: AdminStats["days"] }) {
  const theme = useTheme();
  const [chosen, setChosen] = useState<string | null>(null);
  const shown = days.find(({ day }) => day === chosen) ?? days[days.length - 1];
  const most = Math.max(1, ...days.map(({ users }) => users));
  if (!shown) return null;
  return (
    <View style={styles.chart}>
      <AppText variant="meta" color="textMuted">
        {`${dayLabel(shown.day, true)}: ${number(shown.users)} käyttäjää`}
      </AppText>
      <View style={[styles.bars, { borderBottomColor: theme.border }]}>
        {days.map(({ day, users }) => (
          // The whole column answers to a tap: most bars are too low to hit.
          <Pressable
            key={day}
            onPress={() => setChosen(day)}
            accessibilityRole="button"
            accessibilityLabel={`${dayLabel(day, true)}, ${users} käyttäjää`}
            accessibilityState={{ selected: day === shown.day }}
            style={styles.column}
          >
            <View
              style={[
                styles.bar,
                {
                  height: (users / most) * CHART_HEIGHT,
                  backgroundColor: theme.accent,
                  opacity: day === shown.day ? 1 : 0.45,
                },
              ]}
            />
          </Pressable>
        ))}
      </View>
      <View style={styles.axis}>
        <AppText variant="caption" color="textMuted">
          {dayLabel(days[0].day)}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {`Enimmillään ${number(most)}`}
        </AppText>
        <AppText variant="caption" color="textMuted">
          Tänään
        </AppText>
      </View>
    </View>
  );
}

export default function AdminStatsScreen() {
  const theme = useTheme();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [live, setLive] = useState<LiveStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const [nextStats, nextLive] = await Promise.all([getAdminStats(), getLiveStats()]);
      setStats(nextStats);
      setLive(nextLive);
      setError(false);
    } catch (cause) {
      if (!isTransientNetworkError(cause)) {
        reportHandledError(cause, { area: "admin.stats", operation: "load" });
      }
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const header = useNativeHeader({ title: "Käyttäjämäärät" });

  return (
    <>
      <Stack.Screen options={header} />
      <ScrollView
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
      >
        {loading ? (
          <StateView loading />
        ) : error ? (
          <StateView
            icon="error-outline"
            message="Lukujen lataaminen epäonnistui."
            actionLabel="Yritä uudelleen"
            onAction={() => {
              setLoading(true);
              void load();
            }}
          />
        ) : !stats ? (
          <StateView icon="lock-outline" message="Vain ylläpitäjät näkevät käyttäjämäärät." />
        ) : (
          <>
            <Surface title="Aktiiviset käyttäjät">
              <View style={styles.figures}>
                <Figure value={stats.days[stats.days.length - 1]?.users ?? 0} label="Tänään" />
                <Figure value={stats.activeWeek} label="7 päivää" />
                <Figure value={stats.activeMonth} label="30 päivää" />
              </View>
              <DailyUsers days={stats.days} />
            </Surface>
            <AppText variant="caption" color="textMuted" style={styles.note}>
              Käyttäjä lasketaan päivälle, jona sovellus uusi kirjautumisen. Kun palvelin on
              poissa verkosta, päivälle ei kerry käyttäjiä.
            </AppText>

            <Surface title="Wilma-palvelin nyt">
              {live ? (
                [
                  <Fact key="students" label="Kirjautuneita" value={number(live.students)} />,
                  <Fact key="sessions" label="Istuntoja" value={number(live.sessions)} />,
                  <Fact
                    key="background"
                    label="Ilmoitusten istuntoja"
                    value={number(live.backgroundSessions)}
                  />,
                  <Fact
                    key="started"
                    label="Käynnistetty"
                    value={new Date(live.startedAt).toLocaleString("fi-FI", {
                      day: "numeric",
                      month: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  />,
                ]
              ) : (
                <Fact label="Istunnot" value="Ei saatavilla" />
              )}
            </Surface>

            <Surface title="Käytössä">
              <Fact label="Viesti-ilmoitukset" value={number(stats.messageNotifications)} />
              <Fact label="Puhelimia ilmoituksille" value={number(stats.pushPhones)} />
              <Fact label="Sijainnin jakaminen" value={number(stats.locationSharing)} />
              <Fact label="Taustapaikannus" value={number(stats.backgroundLocation)} />
            </Surface>

            <Surface title="Tilit">
              <Fact label="Yhteensä" value={number(stats.accounts)} />
              <Fact label="Uusia 30 päivässä" value={number(stats.newAccountsMonth)} />
            </Surface>
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: 16, gap: 20 },
  figures: { flexDirection: "row", padding: 16, gap: 12 },
  figure: { flex: 1 },
  label: { flex: 1 },
  note: { paddingHorizontal: 16, marginTop: -12 },
  chart: { padding: 16, gap: 8 },
  bars: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: CHART_HEIGHT,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  column: { flex: 1, height: "100%", justifyContent: "flex-end", paddingHorizontal: 1 },
  bar: { borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  axis: { flexDirection: "row", justifyContent: "space-between" },
});
