---
title: "Main Route Map"
summary: "The main route map explains how OtaMaps separates root redirects, tabs, authenticated auxiliary stacks, welcome flows, debug surfaces, and disabled route files."
topics: [architecture, routes, navigation, onboarding]
sources:
  - id: app-dir
    type: file
    path: app/
  - id: index-route
    type: file
    path: app/index.tsx
  - id: user-preferences
    type: file
    path: lib/userPreferences.ts
  - id: tabs-layout
    type: file
    path: app/(tabs)/_layout.tsx
  - id: feature-constants
    type: file
    path: constants/features.ts
  - id: app-layout
    type: file
    path: app/(app)/_layout.tsx
  - id: me-layout
    type: file
    path: app/(app)/me/_layout.tsx
  - id: me-screen
    type: file
    path: app/(app)/me/index.tsx
  - id: lunch-shifts-admin
    type: file
    path: app/(app)/me/admin/lunch-shifts.tsx
  - id: welcome-layout
    type: file
    path: app/welcome/_layout.tsx
  - id: post-welcome-layout
    type: file
    path: app/welcome/(post)/_layout.tsx
  - id: tsconfig
    type: file
    path: tsconfig.json
  - id: header-fix-session
    type: conversation
    path: /Users/renesaarikko/.codex/sessions/2026/08/11/rollout-2026-08-11T23-13-03-019ff275-0483-77d1-946f-cbe15fb6eee3.jsonl
---

# Main Route Map

The OtaMaps route map is organized by Expo Router groups rather than by a single central router file. The `app/` tree contains a root layout and index route, the `(tabs)` group for primary app tabs, the `(app)` group for authenticated auxiliary screens, a `welcome` group for onboarding and login, debug routes, placeholder routes, and `.tsx.dis` files that are present in the repository but not normal Expo Router pages [@app-dir]. The root shell explains provider setup; this page explains the route surfaces a maintainer should expect when following navigation links from the [Expo Router shell](expo-router-shell).

## Primary Tabs

The active tab layout declares four tab trigger names: `home`, `fablab`, `map`, and `friends`, with `home` declared first [@tabs-layout]. Root redirects send completed signed-in users to `/home`; the tab container itself uses `backBehavior="initialRoute"` rather than an explicit `initialRouteName` property [@index-route] [@tabs-layout]. The visible home tab is titled `Tänään`, map is titled `Kartta`, and friends is titled `Kaverit` [@tabs-layout]. Until December 2026 they were `Wilma`, `Kartta` and `Minä`; the profile screen is now `app/(app)/me/index.tsx`, pushed from a button in the Kaverit bar at the same `/me` address. The `/friends` list and the pushed `/friends/add` screen live in different groups, as `/me` and `/me/settings` did. The FabLab trigger is declared but hidden while static `FABLAB_VISIBLE` is false, so the current committed code exposes three visible tabs unless that feature constant changes [@tabs-layout] [@feature-constants]. All declared triggers use platform symbols or Material icon names: Wilma uses `graduationcap` or `school`, FabLab uses `printer` or `precision_manufacturing`, map uses `map`, and friends uses `person.2` or `group` [@tabs-layout].

The `app/` directory also contains disabled tab files, including `app/(tabs)/debug.tsx.dis`, `app/(tabs)/find.tsx.dis`, and `app/(tabs)/wilma.tsx.dis` [@app-dir]. The TypeScript config explicitly includes two disabled tab files, `debug.tsx.dis` and `wilma.tsx.dis`, even though the `.dis` suffix keeps them outside the normal `.tsx` route shape [@tsconfig]. Use [debug and disabled routes](../../reference/routes/debug-and-disabled-routes) before treating those files as active navigation.

## Auxiliary Authenticated Stack

The `(app)` group is a headerless stack [@app-layout]. Its route neighborhood includes debug screens, Supabase debug screens, friend add/request screens, profile auxiliary screens, a FabLab enablement screen under `me`, admin queue and lunch-shift screens under `me/admin`, a room recording screen for the indoor positioning under `me/admin/room-prints`, an active Wilma account connection screen under `me/wilma`, a redirecting compatibility login route under `me/wilma/login`, and active Wilma schedule, coursework, message, reply, compose, teacher-directory, teacher-schedule, news, news-detail, past-exam, grades, room, room-schedule, and course-selection screens under `wilma` [@app-dir] [@me-layout] [@lunch-shifts-admin]. These routes are not tabs, but they still inherit the root shell providers and can be pushed from tab surfaces.

This split matters for product work. The active home tab contains the main [Wilma](../../concepts/integrations/wilma) dashboard, while auxiliary Wilma routes live under `(app)/wilma` and `(app)/me/wilma` [@app-dir]. FabLab has a declared but currently hidden tab neighborhood for [print jobs](../../concepts/fablab/print-jobs) plus a separate `me/fablab` enablement route; use [enable and test FabLab](../../guides/fablab/enable-and-test-fablab) before treating that flow as visible in normal builds [@app-dir] [@tabs-layout] [@feature-constants]. The Me tab only shows `Jonotilanteen hallinta` and `Ruokailuvuorojen hallinta` to users whose profile role is admin, but those hidden links are presentation gates; read [queue status](../map/queue-status) and [lunch-shift extraction via LLM paste, not a parser](../../decisions/mobile/lunch-shift-llm-extraction) for the Supabase and RPC boundaries before widening access [@me-screen] [@lunch-shifts-admin].

## Welcome And Root Redirects

The `welcome` group has its own layout that declares both `(pre)` and `(post)` as headerless stack screens [@welcome-layout]. The pre-auth group also has its own layout with `screenOptions={{ headerShown: false }}`, while the post-login group now has a matching `app/welcome/(post)/_layout.tsx` that returns a headerless `Stack` [@post-welcome-layout]. That nested layout is required for the permissions route: the August 11, 2026 header fix found that without a `(post)` layout, `permissions.tsx` was flattened into the parent navigator and the parent `Stack.Screen name="(post)"` option did not reliably suppress the default title bar [@header-fix-session]. When adding a new welcome subgroup, give the subgroup its own layout if its children must share header, gesture, or presentation behavior.

The route tree includes `welcome/splash.tsx`, post-onboarding screens under `welcome/(post)`, and pre-auth screens under `welcome/(pre)` [@app-dir]. The pre-auth index is also the entrypoint for the [Wilma auth broker and account linking](../wilma/auth-broker-and-account-linking) flow when Wilma primary auth is enabled. Root navigation should be considered together with the index route described in [Expo Router shell](expo-router-shell), because the route tree alone does not show session-based redirects [@index-route].

The root index route separately handles the first redirect after the custom splash and Supabase session check. Signed-in users are sent to `/home`, the Wilma dashboard tab, only when `isOnboardingComplete()` returns true; otherwise they are sent to `/welcome/(post)/permissions`, and unauthenticated users are sent to `/welcome` [@index-route] [@user-preferences]. That redirect is not visible from the directory shape alone, so route work should read `app/index.tsx` with the route tree and the [onboarding and consent preferences](../auth/onboarding-and-consent-preferences) boundary [@index-route] [@app-dir].

## Placeholder And Debug Surfaces

`app/+not-found.tsx` exists as the root not-found route [@app-dir]. Debug surfaces are split between `(app)/debug`, `(app)/debug/supabase`, and `(app)/debug2` [@app-dir]. The route map should therefore be used as a guardrail: active tabs, authenticated auxiliary screens, debug tools, onboarding screens, and disabled files are separate surfaces even when their filenames look similar.
