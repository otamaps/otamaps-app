---
title: "Getting Started"
summary: "Entry point for understanding the OtaMaps mobile app wiki."
topics: [wiki]
sources:
  - id: package
    type: file
    path: package.json
  - id: root-layout
    type: file
    path: app/_layout.tsx
  - id: map-route
    type: file
    path: app/(tabs)/map.tsx
  - id: home-route
    type: file
    path: app/(tabs)/home.tsx
  - id: fablab-route
    type: file
    path: app/(tabs)/fablab/index.tsx
  - id: tabs-layout
    type: file
    path: app/(tabs)/_layout.tsx
  - id: feature-constants
    type: file
    path: constants/features.ts
  - id: wilma-graphql-client
    type: file
    path: lib/wilma/graphqlClient.ts
  - id: wilma-auth-broker
    type: file
    path: lib/wilma/authBroker.ts
  - id: user-preferences
    type: file
    path: lib/userPreferences.ts
---

# Getting Started

OtaMaps is an Expo Router React Native app whose main work is organized around a tabbed school map, Wilma school data, account/profile flows, BLE-based indoor location, friends, Ruokalinjasto queue status, and an optional FabLab print workflow [@map-route] [@home-route] [@fablab-route]. The repository entrypoint is `expo-router/entry`, and the app depends on native packages for Mapbox maps, Supabase, Google sign-in, BLE scanning, Notifee, Algolia search, and SumUp payments [@package]. Start with the [OtaMaps mobile app](concepts/product/otamaps-mobile-app) concept for the product shape, then read the [Expo Router shell](architecture/app/expo-router-shell) and [main route map](architecture/app/main-route-map) pages before changing navigation or provider boundaries.

## First Pages To Read

The root shell is the first architecture page to read because it wraps the whole app with the SumUp provider, user provider, gesture handler root, Algolia `InstantSearch`, splash/font loading, and BLE background-service auth lifecycle [@root-layout]. The [main route map](architecture/app/main-route-map) then explains how root, tab, authenticated stack, welcome, debug, placeholder, and disabled routes are arranged.

For product context, read [OtaMaps mobile app](concepts/product/otamaps-mobile-app). The map tab is not just a visual route: it combines room data, feature layers, BLE current-room state, friend locations, search, bottom sheets, selected-floor state, and debug mode [@map-route]. The home tab is currently the active Wilma dashboard and includes login, schedule, message, exam, and attendance surfaces in Finnish [@home-route]. The FabLab route code lists the signed-in user's `print_jobs`, subscribes to realtime job changes, and pushes into new-print and job-detail routes, but the committed tab layout hides the FabLab trigger while static `FABLAB_VISIBLE` is false [@fablab-route] [@tabs-layout] [@feature-constants].

## Common Work Areas

For feature work, start with the cluster that owns the user-facing behavior: [map architecture](architecture/map) for indoor-map reading order, [campus map model](concepts/map/campus-map-model) for room and floor vocabulary, [queue status](architecture/map/queue-status) for Ruokalinjasto crowd levels and admin observations, [lunch-shift extraction via LLM paste, not a parser](decisions/mobile/lunch-shift-llm-extraction) for periodic lunch-window imports, [Wilma](concepts/integrations/wilma) for the school-data product concept, [Wilma architecture](architecture/wilma) for auth broker, GraphQL client, and release-proof reading order, [BLE background location](architecture/location/ble-background-location) for indoor tracking, [friends and shared location](concepts/social/friends-and-shared-location) for social location, [schedule sharing](architecture/social/schedule-sharing) for consented friend-visible Wilma week projection, and [print jobs](concepts/fablab/print-jobs) for FabLab.

Use [local development](guides/development/local-development) for commands and validation caveats. Use [runtime and build config](reference/configuration/runtime-and-build-config) when a change touches Expo plugins, identifiers, public environment variables, native permissions, Sentry configuration, or hard-coded provider keys. Use [mobile observability](architecture/runtime/mobile-observability) when changing Sentry, handled-error reporting, telemetry sanitization, or source-map upload behavior. Use [deployment guides](guides/deployment) to choose between server deployment, native EAS production builds, and runtime-compatible EAS Updates. When Wilma work depends on deployed GraphQL fields, resolver behavior, or the Wilma-to-Supabase account exchange, read [Wilma API release verification](guides/deployment/wilma-api-release) before treating client-side checks as production proof, because both the school-data GraphQL client and account broker use the OtaMaps API boundary rather than Supabase directly [@wilma-graphql-client] [@wilma-auth-broker].

Authentication work should start with [Supabase session authority](concepts/authentication/supabase-and-google-auth). Route work should start with [Expo Router shell](architecture/app/expo-router-shell), because auth state, onboarding completion, BLE background lifecycle, search, fonts, and payment provider setup all sit above individual screens [@root-layout] [@user-preferences]. When a change touches privacy choices, post-login routing, location writes, or friend-visible Wilma schedule projection, read [onboarding and consent preferences](architecture/auth/onboarding-and-consent-preferences) and [schedule sharing](architecture/social/schedule-sharing) before changing the BLE, settings, or Wilma dashboard flows.

Supabase and data work should start with [Supabase](concepts/integrations/supabase) for the backend boundary, then move to the page that owns the affected surface: [Supabase session authority](concepts/authentication/supabase-and-google-auth) for Auth, [runtime and build config](reference/configuration/runtime-and-build-config) for URLs and public keys, [map, social, location, queue, and consent tables](reference/supabase/map-social-and-location-tables) for shared table and RPC names including lunch shifts, [FabLab tables and storage](reference/supabase/fablab-tables-and-storage) for print-job storage, [client caches](reference/storage/client-caches) for device-side persistence, [feature flags](architecture/runtime/feature-flags) for flag hydration, and [server deployment](guides/deployment/server-deployment) for the self-hosted Supabase and Wilma API boundary. Validation work should use [local development](guides/development/local-development), [typecheck status](reference/testing/typecheck-status), and [test coverage](reference/testing/test-coverage) so package-wired checks stay separate from unwired helper tests.
