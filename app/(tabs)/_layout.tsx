import { askAboutLunchNudges } from "@/components/canteen/LunchNudgePrompt";
import { AuthProvider } from "@/context/AuthContext";
import { FABLAB_VISIBLE } from "@/constants/features";
import { fonts } from "@/constants/typography";
import { useLunchNudges } from "@/lib/lunchNudge";
import { useNotificationTaps } from "@/lib/wilma/useNotificationTaps";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import React from "react";
import { Platform, useColorScheme } from "react-native";

export default function TabLayout() {
  const isDark = useColorScheme() === "dark";
  useNotificationTaps();
  useLunchNudges(askAboutLunchNudges);

  return (
    <AuthProvider>
      <NativeTabs
        backBehavior="initialRoute"
        minimizeBehavior="onScrollDown"
        tintColor={isDark ? "#51A2FF" : "#3478F5"}
        iconColor={{
          default: isDark ? "#A1A1AA" : "#6B7280",
          selected: isDark ? "#51A2FF" : "#3478F5",
        }}
        labelStyle={{
          // Android's labels are in Roboto unless the face is named, under a
          // page in Figtree. It takes one face for both states.
          default: { color: isDark ? "#A1A1AA" : "#6B7280", ...(Platform.OS === "android" ? fonts.medium : {}) },
          selected: { color: isDark ? "#51A2FF" : "#3478F5" },
        }}
        backgroundColor={
          Platform.OS === "android"
            ? isDark
              ? "#171717"
              : "#FFFFFF"
            : undefined
        }
        indicatorColor={
          Platform.OS === "android"
            ? isDark
              ? "#1E3A5F"
              : "#DCEAFF"
            : undefined
        }
        tabBarRespectsIMEInsets
      >
        <NativeTabs.Trigger
          name="home"
          disableTransparentOnScrollEdge
        >
          <NativeTabs.Trigger.Label>Tänään</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf={{ default: "graduationcap", selected: "graduationcap.fill" }}
            md={{ default: "school", selected: "school" }}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger
          name="fablab"
          hidden={!FABLAB_VISIBLE}
          disableTransparentOnScrollEdge
        >
          <NativeTabs.Trigger.Label>FabLab</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf={{ default: "printer", selected: "printer.fill" }}
            md={{
              default: "precision_manufacturing",
              selected: "precision_manufacturing",
            }}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger
          name="map"
          disableTransparentOnScrollEdge
        >
          <NativeTabs.Trigger.Label>Kartta</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf={{ default: "map", selected: "map.fill" }}
            md={{ default: "map", selected: "map" }}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger
          name="friends"
          disableTransparentOnScrollEdge
        >
          <NativeTabs.Trigger.Label>Kaverit</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf={{ default: "person.2", selected: "person.2.fill" }}
            md={{ default: "group", selected: "group" }}
          />
        </NativeTabs.Trigger>
      </NativeTabs>
    </AuthProvider>
  );
}
