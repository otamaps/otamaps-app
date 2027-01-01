import { SettingSwitch, StateView, Surface, useNativeHeader } from "@/components/ui";
import { setDebugFriendsOn, useDebugFriendsOn } from "@/lib/debugFriends";
import { changeMapSettings, useMapSettings } from "@/lib/mapSettings";
import { Stack } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

/** Everything you can choose about the map. Kept on this phone only. */
export default function MapSettingsScreen() {
  const settings = useMapSettings();
  const isReduced = useReducedMotion();
  const hasDebugFriends = useDebugFriendsOn();
  const header = useNativeHeader({ title: "Kartta", background: "page" });

  return (
    <>
      <Stack.Screen options={header} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {settings ? (
          <Surface>
            <SettingSwitch
              title="Animaatiot"
              description={
                isReduced
                  ? "Pois päältä, koska puhelimesi vähentää liikettä."
                  : "Kerrosten vaihto, huoneen korostus ja kartan siirtymät liikkuvat pehmeästi."
              }
              value={settings.isAnimated && !isReduced}
              disabled={isReduced}
              onValueChange={(isAnimated) => changeMapSettings({ isAnimated })}
            />
            <SettingSwitch
              title="Kevyempi kartta"
              description="Hitaille puhelimille. Piilottaa tuolit, pyörät ja muut pienet yksityiskohdat."
              value={settings.isLight}
              onValueChange={(isLight) => changeMapSettings({ isLight })}
            />
            {__DEV__ ? (
              <SettingSwitch
                title="Testikaverit"
                description="Vain kehitysversiossa. Näyttää kartalla keksittyjä kavereita."
                value={hasDebugFriends}
                onValueChange={setDebugFriendsOn}
              />
            ) : null}
          </Surface>
        ) : (
          <StateView loading />
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 40 },
});
