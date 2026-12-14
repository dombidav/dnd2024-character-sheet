# Background exploration QA � 14 December 2026

[Implementation](implementation.md) � [Original failure](multilevel-qa-2026-12-13.md)

## Baseline and scope

Foundry 14.370, D&D 5e 6.1.1, Siren Song (`EyadqGiMSK85Y5DE`). The scene changed between sessions: the 14 December baseline contained only the original Matr�z token (`Tphnwu91vdJ3yIF1`), with Token Vision disabled. The prior five placed PCs and the two 13 December QA tokens were absent. This externally changed scene was exported before testing, rather than overwritten with an older export.

Baseline: `C:\Users\dombi\Downloads\fvtt-Scene-siren-song-EyadqGiMSK85Y5DE (6).json`.

Token Vision was enabled for this test; native fog mode was already Shared (2). Two new duplicates were created and detached from their Actor before configuration. The existing Matr�z and all player Actor sheets remain outside the test's edit scope.

| Source    | Token ID           | Level             | Elevation | Starting position |
| --------- | ------------------ | ----------------- | --------- | ----------------- |
| Fog QA 05 | `DbOr91yTSRJbyWPP` | 05 Lower gun deck | 40        | x5200/y1430       |
| Fog QA 06 | `ULbrnLwvV6nhVyFH` | 06 Orlop Deck     | 20        | x3000/y1430       |

Both sources are Actor-less, have explicit PC role, enabled 15ft Darkvision, native basicSight override 15ft, and disabled Light Perception. Using water probes outside the hull isolates historical recording from room-wall geometry. No real fog history was reset.

## Builds and automated verification

Every ZIP has a new patch version and prior ZIPs remain in `releases/`:

- 0.0.6: initial background recorder, uploaded; GM startup succeeded.
- 0.0.7: source identity cache fix for native sources whose update counter restarts after recreation. Dahveed startup exposed a native persistence error: directly queried FogExploration documents were not registered in the client's collection before update. This build is not accepted.
- 0.0.8: native collection registration added and enforced by a persistence regression test. Native TextureExtractor.destroy releases the renderer subscription and compression worker on teardown.

`npm run check` passed: 50 test files / 301 tests, strict workspace types, 50 independently compiled documentation examples, ESLint and boolean naming. `npm run build` passed for all three modules. Tweaks production JavaScript: 27.41 kB, 8.85 kB gzip. No runtime dependency was added. Root version 0.9.2 and Ship version 0.0.9 remain unchanged.

## Live acceptance

**Accepted on installed version 0.0.8.** Clients: JustNop (GM), Dahveed, then megamate95. At most GM plus one player client was open concurrently. The checks exercised two water probes on decks 05 and 06, rather than every room on all six decks.

1. Dahveed viewed 05 with Fog QA 05 at C (x5200/y1430). Previously explored A (x4000/y200) remained grey; probe B (x4000/y2500) was black.
2. Both GM and Dahveed switched to 06. Without viewing 05 in either client, the GM moved Fog QA 05 to B, then back to C using TokenConfig. On 06, B stayed black, with no off-deck token visible.
3. Dahveed returned to 05. B was now a grey historical circle, with no token at B; A remained grey. This reproduces the original failure scenario and now passes.
4. Dahveed reloaded. Returning to the loaded 05 view retained B's new history. No module background-save errors were captured.
5. Explored region was enabled: both 05 and 06 received the full grey baseline. After disabling it, 06's unobserved water returned to black, while 05 retained A and B. The unobserved E coordinates (x2600/y2500) stayed black on 05. No artificial baseline was stored as real history.
6. Dahveed disconnected. Megamate95 connected and saw B's new 05 history, confirming cross-user shared persistence.
7. Megamate95 checked 06: E was initially black. Both GM and megamate95 then viewed 05. The GM moved Fog QA 06 from x3000/y1430 to E, then back, without either client viewing 06. E stayed black on the displayed 05 deck, while B's actual 05 history remained.
8. Megamate95 returned to 06: E was grey history, with no token at E. This confirms recording on the opposite unviewed deck, using a second player client.
9. Megamate95 reloaded. Native navigation initially returned to 05; after selecting 06 again, E's history remained. No Tweaks error was captured in the player or GM console checks.

Player startup continued to show the existing Tokenizer directory-creation permission notifications. GM startup also emitted existing third-party deprecation warnings. These are separate from the 0.0.7 FogExploration error, which was fixed and did not recur on 0.0.8.

## Final scene and release state

Final export: `C:\Users\dombi\Downloads\fvtt-Scene-siren-song-EyadqGiMSK85Y5DE (7).json`.

Comparison with export (6) confirms the original Matr�z token source is **exactly equal**, including its embedded data and metadata. The only changed top-level scene fields are `tokenVision`, `tokens`, and `_stats`. Token Vision changed from false to true. Exactly the two Actor-less sources listed above were added, and both were left at their starting coordinates after the movement tests. Exploration Mode remains Shared (2), and Explored region is false. No player Actor sheet, Actor permission, or PC roster setting was edited.

As requested, scene changes and newly gained real fog history were not reverted. The GM and player test tabs were closed; the server remains on with 0.0.8 installed. Prior ZIPs were retained, including the 0.0.6 and 0.0.7 test builds.

Archive: `releases/echoes-of-mystra-tweeks-0.0.8.zip`.

SHA-256: `D2DDF64E2F44982331DCA71961D8623926E01342B1B2BD22F316236C954DBCCB`.
