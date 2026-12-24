---
title: "Deployment Guides"
summary: "Deployment guides route OtaMaps release work between native EAS builds, EAS Updates, server-side Supabase and Wilma API deployment, exposed Git history recovery, and configuration lookup."
topics: [guides, deployment, configuration, mobile, security]
sources:
  - id: app-config
    type: file
    path: app.json
  - id: eas-config
    type: file
    path: eas.json
  - id: wilma-client
    type: file
    path: lib/wilma/graphqlClient.ts
  - id: wilma-auth-broker
    type: file
    path: lib/wilma/authBroker.ts
  - id: supabase-client
    type: file
    path: lib/supabase.ts
  - id: history-rewrite-session
    type: conversation
    path: /Users/renesaarikko/.codex/sessions/2026/08/24/rollout-2026-08-24T14-55-42-01a033a0-5b86-7fa3-bd3b-30837c957990.jsonl
  - id: embedded-rollback-session
    type: conversation
    path: /Users/renesaarikko/.codex/sessions/2026/08/26/rollout-2026-08-26T10-54-28-01a03d10-36f6-76e3-aff4-6bfc6f55c398.jsonl
  - id: github-sensitive-data-removal
    type: web
    url: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository
---

# Deployment Guides

Deployment work in OtaMaps splits by the boundary being changed. Native dependency, permission, plugin, identifier, and version-code changes belong to [EAS production build](eas-production-build), JavaScript and TypeScript fixes that match the installed `runtimeVersion` belong to [EAS production update](eas-production-update), broad Supabase or host changes belong to [server deployment](server-deployment), and Wilma API schema or resolver releases belong to [Wilma API release verification](wilma-api-release) [@app-config] [@eas-config] [@wilma-client] [@wilma-auth-broker] [@supabase-client].

## Choose The Guide

Use [EAS production build](eas-production-build) when a release needs a new native binary. `app.json` owns the current runtime, native identifiers, permissions, Expo plugins, and update URL, while `eas.json` owns the production channel, environment, and store-build profile [@app-config] [@eas-config].

Use [EAS production update](eas-production-update) when the change can be delivered as an OTA bundle to installed production-channel binaries with the same runtime version [@app-config] [@eas-config]. The same guide owns emergency `eas update:roll-back-to-embedded` containment when the latest OTA group must stop being served for a runtime; that operation changes the production update branch but does not create a new native build or store release [@embedded-rollback-session]. Start by inspecting the dirty tree because EAS Update publishes the current bundle state, not only selected files.

Use [server deployment](server-deployment) when the release depends on `https://api.otamaps.fi`, `https://db.otamaps.fi`, Supabase migrations, Google Auth configuration, Storage, or production data correction [@wilma-client] [@wilma-auth-broker] [@supabase-client]. Use [Wilma API release verification](wilma-api-release) when the release specifically depends on Wilma GraphQL schema support, resolver behavior, message data shapes, or Wilma-to-Supabase auth exchange proof [@wilma-client] [@wilma-auth-broker]. Local mobile checks do not prove that those provider and server boundaries are live.

The server guide is intentionally broad because the mobile client depends on both self-hosted Supabase and the OtaMaps Wilma API [@wilma-client] [@wilma-auth-broker] [@supabase-client]. Use its early boundary sections for hostname and tunnel shape, its migration and recovery section for host-side SQL or Storage work, and its named sections for Supabase Studio, Google Auth, and schedule-sharing releases. Use the Wilma API guide for schema drift, resolver defaults, read-only proof, and mutation-approval boundaries.

Use [exposed Git history recovery](exposed-git-history-recovery) when credentials, dotenv files, or provider secrets have reached pushed history. That incident response is separate from ordinary release work because it needs reachable-ref rewrite verification, provider token rotation, GitHub Support purge for pull-request refs and cached views, and collaborator cleanup [@history-rewrite-session] [@github-sensitive-data-removal].

Use [runtime and build config](../../reference/configuration/runtime-and-build-config) as the lookup reference before changing public environment variables, build profiles, Sentry configuration, native permissions, runtime versioning, or provider hostnames.
