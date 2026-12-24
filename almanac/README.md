---
title: "OtaMaps Almanac"
summary: "Repository-owned Almanac entry point for the OtaMaps Expo mobile app."
topics: [wiki]
sources:
  - id: package
    type: file
    path: package.json
---

# OtaMaps Almanac

OtaMaps Almanac is the maintained project wiki for this Expo Router mobile app. The app entrypoint is `expo-router/entry`, and the dependency graph includes native Mapbox, Supabase, Google sign-in, BLE, Notifee, Algolia, SumUp, and Sentry packages [@package].

Use [Getting Started](getting-started) as the detailed reading map. It routes first-time agents toward product shape, app-shell ownership, route boundaries, Wilma, map/location behavior, FabLab, deployment, and validation caveats.

## Entry Points

For an overview of the product and main reading order, start with [Getting Started](getting-started). For direct feature work, jump to the owning concept or architecture hub: [OtaMaps mobile app](concepts/product/otamaps-mobile-app), [Wilma](concepts/integrations/wilma), [Supabase](concepts/integrations/supabase), [map architecture](architecture/map), [campus map model](concepts/map/campus-map-model), [BLE beacons and location](concepts/location/ble-beacons-and-location), [friends and shared location](concepts/social/friends-and-shared-location), [queue status](architecture/map/queue-status), or [print jobs](concepts/fablab/print-jobs).

## Maintenance Bar

This wiki records durable knowledge future agents should not rediscover from scratch: decisions, cross-file flows, invariants, incidents, gotchas, operating procedures, and project context. Do not add pages that only restate nearby code.

Topics live in `topics.yaml`. Pages are Markdown files directly under `almanac/`, including nested folders. Use normal Markdown links between pages and put file evidence in `sources:`.
