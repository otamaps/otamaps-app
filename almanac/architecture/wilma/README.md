---
title: "Wilma Architecture"
summary: "Wilma architecture is the reading hub for OtaMaps school identity, school-data GraphQL, local Wilma session state, route placement, and release-proof boundaries."
topics: [architecture, wilma, authentication, integrations]
sources:
  - id: graphql-client
    type: file
    path: lib/wilma/graphqlClient.ts
  - id: auth-broker
    type: file
    path: lib/wilma/authBroker.ts
  - id: home-route
    type: file
    path: app/(tabs)/home.tsx
  - id: welcome-index
    type: file
    path: app/welcome/(pre)/index.tsx
  - id: account-route
    type: file
    path: app/(app)/me/wilma/index.tsx
---

# Wilma Architecture

Wilma architecture in OtaMaps has two active client boundaries. The auth broker sends Wilma credentials to the OtaMaps API, finishes or links the resulting Supabase session, and stores Wilma GraphQL session material only after the expected Supabase user is verified [@auth-broker]. The GraphQL client uses the same OtaMaps API base for `/graphql`, stores the active Wilma session and saved credentials, retries through single-flight reauthentication, and owns the school-data helpers used by the home dashboard and auxiliary Wilma screens [@graphql-client] [@home-route]. Use this page as the local Wilma reading hub before changing onboarding, account linking, GraphQL reads, Wilma message actions, session storage, or release checks.

## Reading Order

Start with [Wilma auth broker and account linking](auth-broker-and-account-linking) when the change touches primary Wilma login, new-account creation, legacy-account linking, account-settings connect, Supabase exchange verification, or the Wilma primary-auth feature flag. The welcome route submits Wilma credentials through that broker, while the account settings route uses the same broker to connect or refresh Wilma credentials for an existing Supabase user [@welcome-index] [@account-route] [@auth-broker].

Start with [Wilma GraphQL client and reauth](graphql-client-and-reauth) when the change touches school-data reads, message send or reply, caching, request timeout handling, SecureStore session state, capability gates, or screen-facing helper shapes. The home dashboard and auxiliary Wilma stack call the shared client instead of constructing their own active GraphQL transport [@graphql-client] [@home-route].

Use [Wilma endpoints and SecureStore keys](../../reference/wilma/endpoints-and-securestore-keys) when you need exact API paths, GraphQL operation names, storage keys, direct Otawilma REST leftovers, or disabled-route evidence. Use [Wilma API release verification](../../guides/deployment/wilma-api-release) before treating new client helpers, resolver behavior, message data-shape fixes, or account-exchange changes as production-supported.

## Nearby Boundaries

Use [Wilma](../../concepts/integrations/wilma) for the product concept and active screen map. Use [main route map](../app/main-route-map) when the question is whether a Wilma-looking file participates in active navigation. Use [schedule sharing](../social/schedule-sharing) before exposing Wilma lesson data to friends, and use [lunch-shift extraction via LLM paste, not a parser](../../decisions/mobile/lunch-shift-llm-extraction) before changing lunch-window matching against Wilma course codes.
