# Multilevel exploration QA — 13 December 2026

[Implementation](implementation.md) · [Earlier QA](live-qa-2026-12-12.md)

## Result

**Partial acceptance, with a reproduced failure:** exploration on an unviewed level is not recorded. Viewed-level history persists across deck navigation, page reload and another player's later connection. Exploration is isolated by level. The reversible Explored region baseline works on both tested decks and after reconnection.

Installed version: **0.0.5**, Foundry 14.370, D&D 5e 6.1.1, active **Siren Song** scene (`EyadqGiMSK85Y5DE`). Live clients: JustNop (GM), Dahveed, then megamate95. A maximum of two Foundry clients were used concurrently. The specific new tests covered decks **05 Lower gun deck** and **06 Orlop Deck**; this is not a claim that every room on all six decks was exercised.

## Reproducible test

Two Actor-less tokens with explicit PC role provided vision independently of player Actor ownership:

| Source    | Token ID           | Level             | Elevation | Final position |
| --------- | ------------------ | ----------------- | --------- | -------------- |
| Fog QA 05 | `PHJ9xrpyfE59cU0P` | 05 Lower gun deck | 40        | C: x5200/y1430 |
| Fog QA 06 | `XHM4jpTlOkL2T7hi` | 06 Orlop Deck     | 20        | x3000/y1430    |

Fog QA 05 was the original unlinked Skeleton scene token, renamed and detached from its Actor. Fog QA 06 was duplicated from that test token. Both have enabled 15ft darkvision. For the controlled 05 test, native basicSight was explicitly overridden to 15ft and Light Perception disabled; otherwise illuminated areas can be seen beyond the darkvision distance. No player token or Actor was configured.

Existing deck history was not reset. Two previously black water locations outside the ship's hull were chosen as clean probes on deck 05: **A: x4000/y200**, **B: x4000/y2500**. Using unobstructed water avoids room-wall differences obscuring the recording test.

1. Dahveed viewed 06, then 05. With Fog QA 05 at C, the A/B probe regions were black.
2. Both GM and Dahveed viewed **06**. Through TokenConfig, the GM moved Fog QA 05 from C to A, then B, then C, without viewing 05 in either client.
3. Dahveed returned to **05**: A and B were still black. **Fail: background-level recording.**
4. With Dahveed now viewing **05**, the GM moved the same source to A. Its circular sight area and live token appeared. Moving the source back to C left A grey, with no live token at A. B remained black. **Pass: viewed-level recording and history.**
5. On **06**, the same A coordinates stayed black; returning to **05** restored A's grey history. **Pass: per-level isolation and navigation.**
6. Dahveed reloaded and returned to 05. A remained grey. **Pass: persistent history.**
7. Explored region was enabled. Both 05 and 06 showed the full map in grey outside actual sight. Dahveed reloaded while it was enabled and still received the baseline on 06. **Pass: multiple levels and reconnection.**
8. Explored region was disabled. The baseline disappeared on 06; on 05, A's actual history remained grey and B returned to black. **Pass: reversible baseline without erasing history or storing artificial knowledge.**
9. Dahveed disconnected. Megamate95 connected and viewed 05: A's grey history was present without that player having performed the observation. **Pass: shared exploration history across users.**

Darkvision renders observed areas in monochrome; the live-token presence while at A and its disappearance after leaving distinguish actual sight from grey history in this test.

## Cause and practical limit

The current implementation intentionally composites vision polygons only into their own displayed level (`SharedVisionSource.hasActiveLayer`) and permits native fog contributions only for the current level (`SharedToken._isFogExplorationSource`). There is no separate renderer/recorder for unviewed levels. Keeping their sources initialized is sufficient for switching to them later, but does not save areas traversed while no client views that level.

This is now a demonstrated limitation, not just missing test coverage. Fixing it requires recording real sight separately for unviewed levels while preserving their own walls, lights, senses and fog history. A GM's ordinary map view or preview must not be used to fabricate player exploration. No runtime fix was made during this test request.

## State left in the scene

Per the user's instruction, test changes were **not reverted**. The two sources above remain at their final positions. Token Vision is enabled, fog mode remains Shared (2), and **Explored region is off** after its reversal test. The PC roster and module switches were not changed. Additional real fog history on the tested levels remains; no fog reset occurred.

Final native export:

`C:\Users\dombi\Downloads\fvtt-Scene-siren-song-EyadqGiMSK85Y5DE (5).json`

Its five placed PC token sources, including embedded data, compare exactly equal to the pre-test export `(4).json`. No player sheets or Actor permissions were edited. The final export initially stalled in browser automation, succeeded on retry, and both test clients were subsequently closed. Player login again showed the existing Tokenizer directory-creation permission notifications.

No module source changed and no new ZIP was created; deployed version remains 0.0.5.
