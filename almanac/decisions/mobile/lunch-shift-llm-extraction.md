---
title: "Lunch-Shift Extraction Via LLM Paste, Not A Parser"
summary: "OtaMaps has an admin paste a fixed prompt plus the school's periodic ruokailuvuorot PDF into Claude.ai and paste the returned JSON back into the app, instead of writing a bespoke PDF/spreadsheet parser."
topics: [decisions, mobile, lunch-shifts, wilma]
sources:
  - id: core
    type: file
    path: lib/lunchShiftCore.ts
  - id: service
    type: file
    path: lib/lunchShiftService.ts
  - id: admin-screen
    type: file
    path: app/(app)/me/admin/lunch-shifts.tsx
  - id: migration
    type: file
    path: supabase/migrations/20260821120000_lunch_shifts.sql
  - id: home-route
    type: file
    path: app/(tabs)/home.tsx
  - id: friend-sheet
    type: file
    path: components/friends/FriendProfileSheetContent.tsx
  - id: sharing-migration
    type: file
    path: supabase/migrations/20260811232612_share_weekly_schedule_with_friends.sql
  - id: tests
    type: file
    path: tests/lunchShift.test.cjs
---

# Lunch-Shift Extraction Via LLM Paste, Not A Parser

The school lunch-shift source is treated as a period document that maps weekday, time slot, shift, and Wilma course codes to lunch windows; Wilma lesson data gives the course codes the app later matches against those saved rows [@home-route] [@core]. OtaMaps does not parse this document in app or backend code. Instead, an admin copies a fixed extraction prompt from the in-app admin screen, pastes it plus the period's PDF into a Claude.ai conversation, and pastes the JSON it returns back into the app for validation and save [@admin-screen].

The Supabase table and RPC contracts behind this decision are listed in [map, social, location, queue, and consent tables](../../reference/supabase/map-social-and-location-tables). The package-wired pure-helper check is listed in [test coverage](../../reference/testing/test-coverage).

## Status

This decision is active. `app/(app)/me/admin/lunch-shifts.tsx` has no PDF/image parsing code path; it only accepts pasted JSON [@admin-screen].

## Context

Two things rule out a bespoke parser in the committed implementation:

**The app owns validation, not extraction.** The admin prompt asks the external model to produce a strict JSON shape and to omit totals, free-period rows without course codes, empty cells, and illegible cells rather than guessing [@admin-screen]. The local code then validates only the pasted JSON fields, course-code shape, duplicate row shape, and lunch-window matching behavior [@core] [@tests]. There is no committed parser, fixture corpus, or source-document reader that could make PDF layout handling a code-owned contract.

**Human review remains part of the contract.** The admin screen explicitly instructs the operator to use Claude Sonnet 5 with extended thinking or a stronger model, warns that lighter or free models often misread Finnish course codes such as `Ä` and `D1`, and tells the operator to check rows carefully before saving [@admin-screen]. That warning is operational guidance encoded in the UI, not a machine-checkable guarantee.

Given that extraction quality is operator-reviewed and not enforced by a source-document parser, the committed implementation keeps the maintenance burden in a paste-and-review admin workflow and makes the app responsible for schema validation, transactional replacement, and conservative display behavior [@admin-screen] [@core] [@service].

## Decision

- No PDF/spreadsheet parsing code exists anywhere in the app or backend for this feature.
- The admin screen shows a fixed extraction prompt (copyable via `expo-clipboard`) describing the exact JSON schema, and instructs the admin to use at least Claude Sonnet 5 with extended thinking, or a stronger model such as Opus 5, because the UI treats lighter-model course-code mistakes as an operator-visible risk [@admin-screen].
- Pasted JSON is validated client-side before anything is saved (`validateLunchShiftImport`): malformed or out-of-range fields are hard errors that block saving, while course codes that don't match the Wilma code shape (`[A-ZÄÖ]{2,4}\d{1,3}(\.[A-Z0-9]{1,3})?`) are soft warnings the admin can override, since shape alone cannot prove content correctness [@core]. The suffix deliberately allows letters and three digits: real codes include `TO01.A`, `ÄI05.TU`, `MAY01.D1`, and `EAB304.01`, and an earlier numeric-only pattern flagged all of them as suspicious.
- Saving calls `replaceLunchShifts()`, which maps validated slots into the `replace_lunch_shifts` RPC; that `security definer` RPC atomically deletes and re-inserts the whole `lunch_shifts` table in one transaction — full-period-replace, no history retained, matching how the admin actually receives one complete document per period rather than incremental updates [@service] [@migration].
- The student-facing side (`app/(tabs)/home.tsx`'s "Tänään" card) cross-references today's Wilma lesson course codes against the saved rows and shows nothing if there's no unambiguous match, rather than guessing [@home-route] [@core].
- A friend's lunch window appears the same way in their profile sheet, matched against the course codes in their shared weekly schedule [@friend-sheet]. No separate consent gate was added: `shared_weekly_schedules` is already gated server-side by `private.can_view_shared_weekly_schedule()`, which requires both the owner's `schedule_sharing_enabled` preference and an accepted friendship, so a friend who has not opted into schedule sharing yields no lessons, hence no course codes, hence no lunch row [@sharing-migration]. The lookup is skipped entirely when they shared nothing, so opening a non-sharing friend's sheet costs no extra query.

## Consequences

- Correctness now depends on the admin choosing a capable model and reviewing the preview, not on code. The shape-based warning is a safety net, not a guarantee: a wrong-but-shape-valid code (e.g. `MAAD8.03` for `MAA08.03`) will not be flagged and would need to be caught by eye against the source PDF.
- If an extracted document requires inferred end times or ambiguous row handling, tighten the admin prompt and review checklist before adding parsing code. The committed validator only checks that saved `endTime` values are later than `startTime`; it cannot prove that inferred boundaries match the source document [@core] [@admin-screen].
- Two data shapes are deliberately not handled by this workflow: free-text "poikkeusvuorot" exception-day emails (irregular wording, not a stable schema) and "2. tunnin vapaatuntilaiset" (free 2nd-hour) rows with no course code. Both are treated as out of scope; a student with no matching course code for today simply sees no auto-detected lunch row, which is a graceful no-op rather than an error [@core] [@tests].
- If the source document's format stabilizes, or if a reliable cheap/fast model becomes available for this exact extraction, a bespoke parser becomes worth revisiting — this decision rejects it for the current situation, not permanently.
