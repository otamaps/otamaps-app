import { agreeToStorePassword, calendarProblem } from "@/components/calendar/calendarActions";
import {
  AppText,
  Button,
  Row,
  StateView,
  Surface,
  useNativeHeader,
} from "@/components/ui";
import {
  type AppleCalendarStatus,
  type Calendars,
  type CalendarStatus,
  connectAppleCalendar,
  connectCalendar,
  disconnectAppleCalendar,
  disconnectCalendar,
  finishCalendarConnection,
  getCalendars,
  openAppleSubscription,
  syncCalendarNow,
} from "@/lib/calendarConnection";
import { openExternalUrl } from "@/lib/openExternalUrl";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, AppState, ScrollView, StyleSheet, View } from "react-native";

type Work = "apple_connect" | "apple_disconnect" | "connect" | "sync" | "disconnect";

/**
 * The student's Wilma timetable in their own calendar, kept the same by the
 * server. Google's page returns here with `code` and `state`.
 */
export default function CalendarScreen() {
  const header = useNativeHeader({ title: "Kalenteri", background: "page" });
  const { code, state } = useLocalSearchParams<{ code?: string; state?: string }>();
  const [calendars, setCalendars] = useState<Calendars | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [work, setWork] = useState<Work | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      await finishCalendarConnection(code, state);
      const current = await getCalendars();
      if (current.google || current.apple) setCalendars(current);
      else setError("Kalenteri ei ole vielä käytössä.");
    } catch (failure) {
      setError(calendarProblem(failure, "load"));
    }
  }, [code, state]);

  useEffect(() => {
    void load();
  }, [load]);

  // Subscribing happens in the phone's calendar, which tells the app nothing.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") getCalendars().then(setCalendars).catch(() => undefined);
    });
    return () => subscription.remove();
  }, []);

  const run = async (kind: Work, action: () => Promise<Partial<Calendars> | null>) => {
    setWork(kind);
    try {
      const next = await action();
      if (next) setCalendars((now) => now && { ...now, ...next });
    } catch (failure) {
      Alert.alert("Kalenteri", calendarProblem(failure, kind));
    } finally {
      setWork(null);
    }
  };

  const google = (kind: Work, action: () => Promise<CalendarStatus | null>) =>
    void run(kind, async () => {
      const next = await action();
      return next && { google: next };
    });

  const confirmAppleDisconnect = () =>
    Alert.alert(
      "Poistetaanko yhteys?",
      "Lukujärjestys ei enää päivity Apple Kalenteriin. Kalenterin poistat puhelimestasi itse: avaa Kalenteri-appi, valitse Kalenterit ja OtaMapsin kohdalta ⓘ.",
      [
        { text: "Peruuta", style: "cancel" },
        {
          text: "Poista",
          style: "destructive",
          onPress: () =>
            void run("apple_disconnect", async () => ({ apple: await disconnectAppleCalendar() })),
        },
      ],
    );

  const confirmGoogleDisconnect = () =>
    Alert.alert(
      "Poistetaanko yhteys?",
      "OtaMaps-kalenteri ja sen tapahtumat poistetaan Google Kalenteristasi.",
      [
        { text: "Peruuta", style: "cancel" },
        {
          text: "Poista",
          style: "destructive",
          onPress: () => google("disconnect", disconnectCalendar),
        },
      ],
    );

  return (
    <>
      <Stack.Screen options={header} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {!calendars ? (
          error ? (
            <StateView
              icon="event-busy"
              message={error}
              actionLabel="Yritä uudelleen"
              onAction={() => void load()}
            />
          ) : (
            <StateView loading />
          )
        ) : (
          <>
            {calendars.apple ? (
              <AppleCalendar
                status={calendars.apple}
                work={work}
                onConnect={() =>
                  agreeToStorePassword(
                    () =>
                      void run("apple_connect", async () => ({
                        apple: await connectAppleCalendar(),
                      })),
                  )
                }
                onAdd={(status) =>
                  void run("apple_connect", async () => {
                    await openAppleSubscription(status);
                    return null;
                  })
                }
                onDisconnect={confirmAppleDisconnect}
              />
            ) : null}
            {calendars.google ? (
              <GoogleCalendar
                status={calendars.google}
                work={work}
                onConnect={() => agreeToStorePassword(() => google("connect", connectCalendar))}
                onSync={() => google("sync", syncCalendarNow)}
                onDisconnect={confirmGoogleDisconnect}
              />
            ) : null}
          </>
        )}
      </ScrollView>
    </>
  );
}

function AppleCalendar({
  status,
  work,
  onConnect,
  onAdd,
  onDisconnect,
}: {
  status: AppleCalendarStatus;
  work: Work | null;
  onConnect: () => void;
  onAdd: (status: AppleCalendarStatus) => void;
  onDisconnect: () => void;
}) {
  const { connected, added, passwordRefused, lastSyncedAt } = status;
  return (
    <View style={styles.section}>
      <Surface>
        <Summary
          title={
            passwordRefused
              ? "Wilma ei hyväksynyt salasanaasi"
              : added
                ? "Apple Kalenteri on yhdistetty"
                : "Apple Kalenteri"
          }
          description={
            passwordRefused
              ? "Kirjaudu Wilmaan uudelleen, niin kalenteri päivittyy taas."
              : added
                ? `Haettu Wilmasta ${timeOf(lastSyncedAt)}. Puhelimesi päättää, milloin muutokset näkyvät kalenterissa.`
                : connected
                  ? "Hyväksy vielä tilaus Kalenteri-apissa."
                  : "Oppitunnit ja kokeet koko lukuvuodelta puhelimen omaan kalenteriin."
          }
        />
        {/* The phone also fetches the calendar for a preview, before the student
            has accepted it, so `added` can be wrong. Another device uses this too. */}
        {added ? (
          <Row onPress={work ? undefined : () => onAdd(status)}>
            <AppText variant="body" style={styles.rowText}>
              Lisää kalenteriin uudelleen
            </AppText>
          </Row>
        ) : null}
        {connected ? (
          <DisconnectRow
            busy={work === "apple_disconnect"}
            disabled={work !== null}
            onPress={onDisconnect}
          />
        ) : null}
      </Surface>
      {!added ? (
        <View style={styles.action}>
          <Button
            title="Lisää Apple Kalenteriin"
            loading={work === "apple_connect"}
            disabled={work !== null}
            onPress={() => (connected ? onAdd(status) : onConnect())}
          />
        </View>
      ) : null}
      <AppText variant="meta" color="textMuted" style={styles.note}>
        Puhelin tilaa lukujärjestyksesi salaisesta osoitteesta. Älä jaa sitä: osoitteella näkee
        lukujärjestyksesi. Saat uuden osoitteen poistamalla yhteyden ja lisäämällä sen uudelleen.
      </AppText>
    </View>
  );
}

function GoogleCalendar({
  status,
  work,
  onConnect,
  onSync,
  onDisconnect,
}: {
  status: CalendarStatus;
  work: Work | null;
  onConnect: () => void;
  onSync: () => void;
  onDisconnect: () => void;
}) {
  const mustReconnect = status.status === "google_lost" || status.status === "calendar_gone";
  return (
    <View style={styles.section}>
      <Surface>
        <Summary title={titleOf(status)} description={descriptionOf(status)} />
        {status.connected && !mustReconnect ? (
          <Row onPress={() => void openExternalUrl("https://calendar.google.com/")}>
            <AppText variant="body" style={styles.rowText}>
              Avaa Google Kalenteri
            </AppText>
          </Row>
        ) : null}
        {status.connected ? (
          <DisconnectRow
            busy={work === "disconnect"}
            disabled={work !== null}
            onPress={onDisconnect}
          />
        ) : null}
      </Surface>
      <View style={styles.action}>
        {!status.connected || mustReconnect ? (
          <Button
            title={mustReconnect ? "Yhdistä uudelleen" : "Yhdistä Google Kalenteri"}
            loading={work === "connect"}
            disabled={work !== null}
            onPress={onConnect}
          />
        ) : (
          <Button
            title="Päivitä nyt"
            loading={work === "sync"}
            disabled={work !== null}
            onPress={onSync}
          />
        )}
      </View>
      <AppText variant="meta" color="textMuted" style={styles.note}>
        OtaMaps tekee Google-tilillesi oman kalenterin ja näkee vain sen, ei muita kalentereitasi.
        Googlelle lähetetään oppituntien ja kokeiden nimet, ajat, tilat ja opettajat, mutta ei
        arvosanoja.
      </AppText>
    </View>
  );
}

function Summary({ title, description }: { title: string; description: string }) {
  return (
    <Row>
      <View style={styles.rowText}>
        <AppText variant="rowTitle">{title}</AppText>
        <AppText variant="meta" color="textMuted" style={styles.rowDescription}>
          {description}
        </AppText>
      </View>
    </Row>
  );
}

function DisconnectRow({
  busy,
  disabled,
  onPress,
}: {
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Row chevron={false} onPress={disabled ? undefined : onPress}>
      <AppText variant="body" color="danger">
        {busy ? "Poistetaan…" : "Poista yhteys"}
      </AppText>
    </Row>
  );
}

function titleOf({ connected, status, passwordRefused }: CalendarStatus): string {
  if (!connected) return "Google Kalenteri";
  if (status === "google_lost") return "Googlen lupa puuttuu";
  if (status === "calendar_gone") return "Kalenteri on poistettu";
  if (passwordRefused) return "Wilma ei hyväksynyt salasanaasi";
  return "Google Kalenteri on yhdistetty";
}

function descriptionOf({ connected, status, passwordRefused, lastSyncedAt }: CalendarStatus): string {
  const pace = "Muutokset päivittyvät noin puolen tunnin välein.";
  if (!connected) return `Oppitunnit ja kokeet koko lukuvuodelta. ${pace}`;
  if (status === "google_lost") return "Lupa on poistettu Google-tililläsi. Yhdistä kalenteri uudelleen.";
  if (status === "calendar_gone") return "OtaMaps-kalenteri on poistettu Googlessa. Yhdistä uudelleen, niin se tehdään uudestaan.";
  if (passwordRefused) return "Kirjaudu Wilmaan uudelleen, niin kalenteri päivittyy taas.";
  if (!lastSyncedAt) return `Kalenteria ei ole vielä päivitetty. ${pace}`;
  return `Päivitetty ${timeOf(lastSyncedAt)}. ${pace}`;
}

function timeOf(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("fi-FI", {
    day: "numeric",
    month: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 40 },
  section: { marginBottom: 28 },
  rowText: { flex: 1 },
  rowDescription: { marginTop: 4 },
  action: { paddingHorizontal: 16, paddingTop: 20 },
  note: { paddingHorizontal: 20, paddingTop: 14 },
});
