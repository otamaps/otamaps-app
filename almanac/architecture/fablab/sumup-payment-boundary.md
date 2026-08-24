---
title: "SumUp Payment Boundary"
summary: "The SumUp payment boundary keeps checkout creation behind an authenticated backend endpoint while the mobile app initializes and presents the SumUp payment sheet for FabLab print jobs."
topics: [architecture, fablab, payments, configuration]
sources:
  - id: root-layout
    type: file
    path: app/_layout.tsx
  - id: package
    type: file
    path: package.json
  - id: sumup-patch
    type: file
    path: patches/sumup-react-native-alpha+0.1.36.patch
  - id: job-detail
    type: file
    path: app/(tabs)/fablab/[jobId].tsx
  - id: setup-doc
    type: file
    path: docs/SUMUP_CHECKOUT_SETUP.md
  - id: rn-sdk-doc
    type: file
    path: llm/sumup.md
  - id: node-sdk-doc
    type: file
    path: llm/sumupsdk.md
---

# SumUp Payment Boundary

The SumUp payment boundary is the split between FabLab job payment UI in the React Native app and checkout creation outside the app. The active print-job detail screen gets the user's Supabase access token, posts to `EXPO_PUBLIC_BACKEND_URL + /jobs/:id/checkout`, expects a `checkoutId`, and then uses `sumup-react-native-alpha` to initialize and present the payment sheet [@job-detail]. The root layout supplies the SumUp provider with `EXPO_PUBLIC_SUMUP_API_KEY`, while the checkout setup document requires the SumUp secret to stay only on the authenticated backend [@root-layout] [@setup-doc].

## Runtime Path

`app/_layout.tsx` wraps the app navigation in `SumUpProvider` and passes `process.env.EXPO_PUBLIC_SUMUP_API_KEY || ''` as the provider public key [@root-layout]. The print job detail route calls `useSumUp()` directly to obtain `initPaymentSheet` and `presentPaymentSheet` [@job-detail]. This means the payment sheet dependency is available globally, while job-specific checkout creation is triggered only from statuses that expose payment UI.

When the user taps "Pay Now" or the inline "Pay" button, `handlePayNow()` requires a loaded job and an authenticated Supabase session [@job-detail]. It sends a POST request to `${BACKEND_URL}/jobs/${job.id}/checkout` with `Authorization: Bearer <access_token>`, handles non-2xx responses by reading an optional JSON `message`, and expects the success response body to contain `checkoutId` [@job-detail]. The checkout id is then passed to `initPaymentSheet({ checkoutId })`, and a successful initialization is followed by `presentPaymentSheet()` [@job-detail].

The native payment sheet dependency has an iOS build compatibility patch. `package.json` runs `patch-package` after install, and `patches/sumup-react-native-alpha+0.1.36.patch` removes the SDK podspec's New Architecture-only React Codegen, RCT-Folly, RCTRequired, RCTTypeSafety, and ReactCommon turbomodule dependencies [@package] [@sumup-patch]. Keep that patch with the `sumup-react-native-alpha` version unless the SDK is upgraded and the replacement podspec is proven against an iOS EAS archive.

## Backend And Secret Boundary

The active screen treats the backend as the checkout authority. The mobile app sends only the authenticated job request to `/jobs/:id/checkout`; it does not include amount, merchant code, or a SumUp secret in that request [@job-detail]. This matches `docs/SUMUP_CHECKOUT_SETUP.md`, which says the backend must authenticate the user, authorize job access, derive amount and merchant data from trusted server-side state, create the checkout with a server-held secret, and return only `{ "checkoutId": "..." }` [@setup-doc]. It also fits the SumUp React Native guide copied into the repository, which says checkout ids are created on a backend and then passed to the SDK payment sheet [@rn-sdk-doc].

Because `EXPO_PUBLIC_*` values are exposed to the Expo client bundle, future production work must keep SumUp secret-key checkout creation outside the mobile app and behind the authenticated backend endpoint already used by job detail [@setup-doc] [@job-detail]. The Node SDK note shows why this split matters: server checkout creation needs an API key passed to `new SumUp({ apiKey })`, so that key belongs in backend secret storage rather than a public Expo environment variable [@node-sdk-doc] [@setup-doc].

## Setup Contract

`docs/SUMUP_CHECKOUT_SETUP.md` is the current local setup contract for this boundary. It documents `EXPO_PUBLIC_SUMUP_API_KEY` as a `sup_pk_` public key used by `SumUpProvider`, documents `EXPO_PUBLIC_BACKEND_URL` as the authenticated checkout service, and explicitly forbids putting a `sup_sk_*` value in the app [@setup-doc]. If a SumUp credential appears in Git history or a mobile bundle, the setup document says to revoke it immediately because deleting the current file does not invalidate the exposed value [@setup-doc].

## Status Coupling

The payment boundary is coupled to [print upload and status](print-upload-and-status) through job statuses and estimated fields. The detail route shows the larger cost card when status is `cost_estimated`, shows the compact payment-required panel when status is `awaiting_payment`, and relies on realtime job updates after a payment attempt rather than manually marking the job paid [@job-detail]. The job model supports `estimated_cost`, `estimated_grams`, and `estimated_duration_minutes`, so the backend that creates checkouts must agree with the same cost fields that the user sees [@job-detail].

For the user-facing job model that payment belongs to, see [FabLab print jobs](../../concepts/fablab/print-jobs).
