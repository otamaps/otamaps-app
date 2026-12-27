# Brag Plan: OtaMaps

Run started 2026-09-28-182931. Landscape 1920×1080, 20 seconds. Finnish. No narration.

## Planning rubric
1. OtaMaps is a native campus app with indoor room search, maps and school-day information.
2. Strongest capability: select a room search result and the app changes floor and focuses the room.
3. Visual hook: oversized “Missä mun luokka on?” beside a room marker that resolves into the map.
4. Product UI: “Hae huoneita...”, floor buttons 4–0, room search result, selected room and “Kerros” sheet.
5. Shortest satisfying film: 20 seconds, one complete action.
6. Tone: app-store; Finnish school-day confidence, light and crisp.
7. Audio: upbeat music bed with three quiet UI taps and a restrained reveal thud.
8. Caption: “Missä mun luokka on? OtaMaps kokoaa huonehaun, sisäkartan ja koulupäivän tiedot samaan sovellukseen.”
9. Flow: open map → search for room → choose result → correct floor and selected room sheet.

## Visual identity
Figtree Regular/SemiBold/Bold from project. Background #F7F8FA; text #14171C; accent #2b7fff; secondary #657080. Map surfaces #E8F0FD and #C8DBF8. Source-faithful labels and simplified UI recreation. Demo room A203, floor 2 and geometry are illustrative, not a current campus-data capture; mark “Havainnekuva · esimerkkitiedot” throughout the demo. No real people or account data. No route-line turn-by-turn claim.

## Storyboard
### 0–3s · Hook
“Missä mun / luokka on?” large left. Oversized A203 map pin right. Small OtaMaps identity. Fast entrance, 2s reading hold. Warm opening music; soft reveal accent. Pin scales into product composition.
### 3–8s · Search
Headline “Huone löytyy / hakemalla.” UI on right: type A → A2 → A203 into source placeholder “Hae huoneita...”. A203 result appears, simulated tap selects it at 7.02s. Headline holds 4s. Tap cue at selection; natural typing timing for readability.
### 8–13s · Result
Headline “Oikea kerros. / Oikea huone.” Selected floor switches 1→2, room highlights blue, camera modestly focuses room, sheet rises with A203 and Kerros 2. No drawn route. UI selection tap at 8.02s. Entire result holds 3s.
### 13–17s · Product breadth
“Enemmän kuin / kartta.” Maintain map result. Two editorial labels arrive at 13.51 and 14.52: “Huonehaku” and “Koulupäivän tiedot”. Avoid fabricated live schedules, user counts or releases. Soft transition.
### 17–20s · Outro
Product icon + OtaMaps lockup. “Vähemmän etsimistä.” Full settled 2.3s hold, music resolves and fades. Outro reveal at 17.02s.

## Music cue guidance
Bundled Happy Beats / Business Moves vol 1, estimated 120.19 BPM. Strong cue 17.02s for final lockup. Beat grid 7.02/8.02 selection actions; 13.51/14.52 readable labels. Readability takes precedence. Source preset: brag/assets/music/cues/happy-beats-business-moves-vol-1-by-ende-dot-app.music-cues.json. Use sparse motion-matched SFX. Audio reactive: subtly modulate the selected-room halo using pre-extracted bass, never text.

## Source evidence
components/globalSearch.tsx: search placeholder, result selection, floor changes.
app/(tabs)/map.tsx: room selection and focus.
components/sheets/roomModalSheet.tsx: room identity and Kerros information.
app/(tabs)/home.tsx: school information.
constants/typography.ts and assets/fonts: Figtree.
Almanac context: almanac/concepts/map/campus-map-model.md and almanac/concepts/product/otamaps-mobile-app.md; checked against source.
