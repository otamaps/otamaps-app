---
title: "Supabase"
summary: "Supabase is OtaMaps' mobile auth, data, storage, and realtime backend, while the Wilma GraphQL API remains a separate OtaMaps API boundary."
topics: [concepts, integrations, supabase]
sources:
  - id: supabase-client
    type: file
    path: lib/supabase.ts
  - id: wilma-client
    type: file
    path: lib/wilma/graphqlClient.ts
  - id: wilma-auth-broker
    type: file
    path: lib/wilma/authBroker.ts
  - id: user-preferences
    type: file
    path: lib/userPreferences.ts
  - id: room-service
    type: file
    path: lib/roomService.ts
  - id: location-service
    type: file
    path: lib/bleLocationService.ts
  - id: friends-handler
    type: file
    path: lib/friendsHandler.ts
  - id: shared-schedule
    type: file
    path: lib/sharedSchedule.ts
  - id: fablab-route
    type: file
    path: app/(tabs)/fablab/index.tsx
  - id: tabs-layout
    type: file
    path: app/(tabs)/_layout.tsx
  - id: feature-constants
    type: file
    path: constants/features.ts
  - id: feature-flags
    type: file
    path: lib/featureFlagService.ts
---

# Supabase

Supabase is OtaMaps' mobile backend for app sessions, public data tables, Storage, Realtime, and PostgREST/RPC access. The shared client in `lib/supabase.ts` reads `EXPO_PUBLIC_SUPABASE_URL`, falls back to `https://db.otamaps.fi`, persists Auth sessions in AsyncStorage, and starts or stops token auto-refresh with React Native `AppState` [@supabase-client]. Wilma school-data GraphQL and Wilma-to-Supabase account exchange are not Supabase database GraphQL: they use the separate OtaMaps API origin that the Wilma client and auth broker build from `EXPO_PUBLIC_OTAMAPS_API_URL` [@wilma-client] [@wilma-auth-broker].

## What Supabase Owns

Supabase owns the signed-in app session and the table-backed product data that the mobile client reads and writes. User preferences store onboarding, profile source, friend location, weekly schedule sharing, anonymous analytics, background tracking, and consent policy state [@user-preferences]. Map room and feature data come from Supabase tables through `roomService`, not bundled static GeoJSON [@room-service]. BLE location uploads use Supabase for identified `locations` rows and anonymous crowd samples after the relevant consent choices are enabled [@location-service] [@user-preferences].

The same backend supports the social and FabLab neighborhoods. Friend lists are assembled from accepted `relations`, `users_ff` profiles, and current `locations` rows [@friends-handler]. Weekly Wilma sharing writes sanitized rows to `shared_weekly_schedules` only when the user has enabled schedule sharing [@shared-schedule] [@user-preferences]. The FabLab route reads the signed-in user's `print_jobs`, joins filament data, and listens for realtime job updates, but the normal committed tab layout hides that trigger while static `FABLAB_VISIBLE` is false [@fablab-route] [@tabs-layout] [@feature-constants]. Feature flags are fetched from Supabase and cached locally as the enabled-flag set [@feature-flags].

## Reading Order

Start with [Supabase and Google auth](../authentication/supabase-and-google-auth) for session authority. Use [map, social, location, queue, and consent tables](../../reference/supabase/map-social-and-location-tables) for table, view, and RPC lookup outside FabLab, and [FabLab tables and storage](../../reference/supabase/fablab-tables-and-storage) for print-job storage. Use [client caches](../../reference/storage/client-caches) when a change touches AsyncStorage or SecureStore keys, [feature flags](../../architecture/runtime/feature-flags) for flag hydration, and [server deployment](../../guides/deployment/server-deployment) before changing `db.otamaps.fi`, migrations, Storage, or the self-hosted Supabase deployment.

When a change touches Wilma login or school-data reads, keep the boundary explicit. Supabase Auth remains the app session authority, but active Wilma GraphQL requests and Wilma primary-auth exchange calls go through the OtaMaps API described by [Wilma](wilma), [Wilma GraphQL client and reauth](../../architecture/wilma/graphql-client-and-reauth), and [Wilma auth broker and account linking](../../architecture/wilma/auth-broker-and-account-linking) [@wilma-client] [@wilma-auth-broker].
