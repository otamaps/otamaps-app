---
title: "Wilma API Release Verification"
summary: "Use this guide when a mobile or backend change depends on the sibling OtaMaps Wilma API schema, resolver behavior, or Wilma-to-Supabase auth exchange."
topics: [guides, deployment, wilma, testing, security]
sources:
  - id: wilma-graphql-client
    type: file
    path: lib/wilma/graphqlClient.ts
  - id: wilma-auth-broker
    type: file
    path: lib/wilma/authBroker.ts
  - id: wilma-schema-session
    type: conversation
    path: /Users/renesaarikko/.codex/sessions/2026/08/11/rollout-2026-08-11T23-40-23-019ff28e-0e0c-7383-be65-1ff5a35ceaa4.jsonl
  - id: wilma-null-exams-session
    type: conversation
    path: /Users/renesaarikko/.codex/sessions/2026/08/23/rollout-2026-08-23T16-16-41-01a02ec4-24b0-7463-9a0b-cda69219bf06.jsonl
  - id: wilma-system-message-session
    type: conversation
    path: /Users/renesaarikko/.codex/sessions/2026/10/01/rollout-2026-10-01T17-43-10-01a0f7eb-5296-71c0-a672-94513566b12c.jsonl
---

# Wilma API Release Verification

Use this guide when a change in OtaMaps depends on the sibling Wilma API rather than only the Expo client. The mobile app builds one OtaMaps API origin for both `/graphql` school-data requests and `/v1/auth/wilma/*` account-exchange endpoints, so a mobile bundle can be correct while the deployed API schema, resolver behavior, or auth-exchange runtime still lacks the fields and data shapes the app needs [@wilma-graphql-client] [@wilma-auth-broker]. Server proof therefore has to include the API container and real GraphQL response bodies, not just local mobile checks or public health endpoints.

Use [deployment guides](../deployment) first when the release boundary is unclear. This page is the specialized path for Wilma API schema, resolver, message data-shape, and Wilma-to-Supabase account-exchange proof.

## Client Contract

The client appends `/graphql` to `EXPO_PUBLIC_OTAMAPS_API_URL`, defaults that base to `https://api.otamaps.fi`, and attaches the stored `X-Wilma-Session` token to authenticated GraphQL requests [@wilma-graphql-client]. The same API base owns `/v1/auth/wilma/start`, `/v1/auth/wilma/create`, `/v1/auth/wilma/link-legacy`, and `/v1/auth/wilma/connect`; the legacy-link and connect paths require a Supabase bearer token [@wilma-auth-broker]. A release that changes either host, token contract, auth exchange, or GraphQL operation shape must be checked against both client files before it is treated as complete.

`lib/wilma/graphqlClient.ts` contains read helpers for profile, schedule, coursework, messages, message detail, recipients, teacher schedules, attendance, news, past exams, gradebook, matriculation results, rooms, room schedules, selected courses, course trays, and course-tray detail, plus write helpers for message send and reply [@wilma-graphql-client]. That helper list is the app-side demand signal, not proof that production exposes every field. The August 11, 2026 schema incident showed that `/health` and basic GraphQL routing can stay healthy while production rejects app queries such as `messages(folder: MessageFolder!)` until the full-schema image is deployed [@wilma-schema-session].

## Release Sequence

Start from the deployed API source and image state, not from a dirty or narrow sibling checkout. For Wilma backend changes, build and test the sibling API, retain a rollback image or source backup, deploy the candidate container, verify `/health`, and then run a credentialed GraphQL read sweep across the exact app operations that changed or depend on the changed schema [@wilma-schema-session]. Log out temporary Wilma and Supabase sessions after verification so the release check does not leave durable test sessions behind [@wilma-schema-session].

The October 1, 2026 automated-message repair recorded useful deployment starting points, not timeless current truth: the production API service was `otamaps-wilma-api` on `fablabserver`, deployed from `/home/fablab/otamaps-api/source` with Compose at `/home/fablab/otamaps-api/compose.yml` [@wilma-system-message-session]. Re-verify those paths and the running image before acting, and use a clean deployed-source copy when the local sibling checkout is dirty [@wilma-system-message-session]. That run also hit a Corepack `Cannot find matching keyid` failure and used the Node 24 `pnpm` binary directly; treat that as a recovery note for the same error, not as a required command for every release [@wilma-system-message-session].

If the candidate source or image lacks fields that the app already uses, restore schema parity before applying the narrow fix. The August 23, 2026 schedule repair recovered by rolling back an incomplete-schema image, rebuilding the schedule fix on the known-good full-schema production image, and checking that the final Query field list and schedule resolver behavior matched the app's active reads [@wilma-null-exams-session]. This is the pattern to preserve for hotfixes: the fix should not remove unrelated GraphQL fields just because the incident being repaired is narrow.

## Response Checks

GraphQL HTTP 200 is only transport success. Resolver failures can return `errors` with `data: null`, so release checks must inspect the JSON body, including `errors` and `extensions`, before calling an endpoint healthy for the app [@wilma-null-exams-session]. Unauthenticated GraphQL responses that reach an `UNAUTHENTICATED` error are useful schema-routing proof, but they are not authenticated user-path proof; when credentials are unavailable, state that limitation instead of substituting the unauthenticated check for a real dashboard, schedule, or message verification [@wilma-null-exams-session].

Keep proof read-only unless the user explicitly approves a write. Message send, reply, course-selection, or other Wilma mutations can change a real upstream Wilma account, while schema and resolver availability can usually be checked through introspection and read queries [@wilma-graphql-client] [@wilma-schema-session]. If a write path itself is the release target, get explicit approval for the concrete send, reply, or course-selection action and record the cleanup expectations before running it.

## Message Data Shape

Message-list fixes need data-shape verification as well as schema verification. On October 1, 2026, production `messages` failed for users whose inbox included automated Wilma messages without human sender metadata; the accepted behavior is to preserve ordinary sender labels while returning those system-message rows with sender `Wilma` so the whole message list remains available [@wilma-system-message-session]. Later message resolver releases should reproduce the failing mixed sender set, run the backend suite, compare the candidate against the previous production behavior, deploy with rollback retained, and verify a GraphQL response body without `errors` [@wilma-system-message-session].

## Completion Criteria

A Wilma API release is complete only when the deployed API image is known, rollback is retained, public health passes, the changed authenticated GraphQL operations return response bodies without unexpected `errors`, app/API schema drift has been checked, and any mutation proof was explicitly approved [@wilma-schema-session] [@wilma-null-exams-session] [@wilma-system-message-session]. Use [server deployment](server-deployment) for the wider host, Cloudflare Tunnel, Supabase, and Studio operational boundary; use [Wilma GraphQL client and reauth](../../architecture/wilma/graphql-client-and-reauth) and [Wilma endpoints and SecureStore keys](../../reference/wilma/endpoints-and-securestore-keys) to identify the current client operations before building the backend proof.
