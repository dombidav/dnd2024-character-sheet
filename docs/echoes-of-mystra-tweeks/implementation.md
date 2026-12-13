# Echoes of Mystra Tweaks implementation

[Wiki home](../README.md) · [Setup and controls](../../packages/echoes-of-mystra-tweeks/README.md)

## Native integration

Campaign inspection on 7 December 2026: Foundry 14.370, D&D 5e 6.1.1, Siren Song with six native levels. Shared fog was enabled but Token Vision was disabled. Active modules included libWrapper, Swipe, Token Defaults, Additional Metric Ruler Labels, Wayfinder, VTT Presenter, Paper and Ship. No separate Shared Vision/fog module was active. The module adds no runtime dependency and retains the configured ruler's labels.

APIs were checked against installed Foundry 14.369 source and official 14.370 documentation:

- [Token](https://foundryvtt.com/api/v14/classes/foundry.canvas.placeables.Token.html): native sources, control/release and visibility.
- [CanvasVisibility](https://foundryvtt.com/api/v14/classes/foundry.canvas.groups.CanvasVisibility.html): source initialization, detection configuration and fog composition.
- [FogManager](https://foundryvtt.com/api/v14/classes/foundry.canvas.perception.FogManager.html): per-level player fog union. Preview excludes private GM fog, which native GM union otherwise adds.
- [VisibilityFilter](https://foundryvtt.com/api/v14/classes/foundry.canvas.rendering.filters.VisibilityFilter.html): shader generation and uniforms. The artificial explored baseline never enters the exploration texture.
- [ClockwiseSweepPolygon](https://foundryvtt.com/api/v14/classes/foundry.canvas.geometry.ClockwiseSweepPolygon.html): closest sight collision on the viewed level, without 3D surface collision.

Local declaration bridges cover omitted APIs and older detection/vertex signatures in the upstream types. Shared core packages remain unchanged.

## State and cost

The PC roster is a GM-owned setting of Actor IDs; token flags override membership. Existing documents are never migrated in bulk. New-token defaults use a synchronous source update, without competing multi-client writes. Actor ownership is never updated.

Every eligible PC remains a native source across levels, including after canvas rebuilds. Native `TokenDocument.viewed` normally excludes other decks entirely; the adapter retains PC objects for their sources while preserving native level inclusion for their meshes and emitted lights. Rendered polygons are confined to their deck; detection retains native senses and surface collision. Source updates follow document/perception events. Selection-induced source reinitializations are skipped because selection cannot change party membership. Native UI, sounds and occlusion still refresh.

Preview loads player-only fog with the canvas temporarily hidden, suppresses commits, and resets on scene changes. Level changes preserve preview. The panel's eye button hides or shows the details locally without changing vision or preview state. Its collapsed state survives canvas rebuilds for the page session; the amber preview border stays visible. It uses the existing delegated click listener, with no additional subscription, setting write or canvas refresh. Panel listeners use an AbortController released on teardown. CONFIG adapters are installed once and delegate when inactive. Native exploration records the displayed level; this module does not add a background fog renderer for unviewed levels.

The ruler tests one segment only during native refresh. Wall events can refresh it; there is no idle scan. Its reused graphics and label are destroyed with the ruler. No chat or cursor-movement notifications are emitted.

Two shader uniforms control exploration. The scene flag applies on every visited level and later connections. Disabling it or the feature changes the shader without resetting actual history.

## Conditional token elevation

The default-on world setting **Conditional token elevation** filters the native above-token tooltip using prepared `Actor.statuses`: only `flying`, `burrowing` or `falling` permits the native elevation text. Actor-less tokens and unrelated statuses do not qualify. There are no document writes or quick controls. Disabling delegates to native text, including its units, rounding and zero-relative-elevation suppression.

The adapter extends the configured Token class after shared vision registration. It overrides the verified v14 [`_getTooltipText` and `_refreshEffects` methods](https://foundryvtt.com/api/v14/classes/foundry.canvas.placeables.Token.html). The status IDs match [D&D 5e 6.1.1 configuration](https://github.com/foundryvtt/dnd5e/blob/release-6.1.1/module/config.mjs). Installed v14 source confirms Actor/embedded effect updates already request token effect redraws. The adapter compares eligibility during that existing refresh and requests a tooltip refresh only when it changes, avoiding font measurement on unrelated effect updates. Setting changes refresh placed and preview tokens once; no polling or additional hook listeners are used.

## Verification

Automated coverage includes party membership across levels, explicit roles, Hidden exclusion, GM selection versus preview, empty-source fallback, NPC sight preservation, player-only fog composition, preview commit suppression, artificial baseline isolation, last-segment 2D collision, inactive/remote measurements and display destruction. Packaging fixtures verify separate 0.0.1 → 0.0.2 ZIPs with root metadata and prior archives preserved.

On 7 December 2026, archives 0.0.1, 0.0.2 and 0.0.3 were created sequentially and retained. Version **0.0.3** is installed and enabled on Sqyre. The ZIP SHA-256 is `26285717B7D75D4CF12A630AC378320463CB41EE165D5C5C38ACAD902FD29AB6`. Root version 0.9.2 and Ship version 0.0.9 were preserved.

Live checks used a GM-only, navigation-hidden **Echoes Tweaks QA** duplicate of Siren Song. The original active scene's Token Vision setting was preserved. Verified:

- The saved PC roster survives reopening and server restart. Five placed PCs on three decks appear in the source list; NPCs are excluded.
- Plain PC selection keeps normal GM view. The preview button opens the full-party view from a single selection; explicit exit restores GM view.
- All five sources remain listed after changing from deck 02 to 04 and 06. A deck without current PC sight is black rather than revealed by GM privileges.
- Explored region changes that black deck to a grey map, persists in SceneConfig, and returns it to black when disabled.
- Returning to Siren Song while preview is active resets preview. No module errors were captured in the test tab.

`npm run check` passed: 48 test files / 283 tests, strict workspace type checks, 50 independently compiled documentation examples, ESLint and boolean naming. `npm run build` passed for all three modules. Tweaks production JavaScript is 17.48 kB (6.10 kB gzip).

The 7 December live session had only the GM connected. Separate player clients, sheet-access restrictions, late joins, and the complete A/B/C historical-fog scenario were not verified in that session. Ruler collision, nearest marker, last-segment selection and cleanup are covered by automated tests; browser drags ended before a visible active measurement could be inspected. These are verification limits, not claims of live acceptance.

See the [12 December live QA report](live-qa-2026-12-12.md) for subsequent testing with Dahveed and megamate95, partial historical-fog verification, and scene/settings restoration verified on 13 December after the server restart. All five placed PC tokens match the original export exactly. Scene data matches after native metadata and same-scene UUID normalization; actual fog history gained during testing remains. The module's 4 test files / 13 tests passed again on 12 December; no new ZIP was created.

### Collapsible panel — 0.0.4, 13 December

Version **0.0.4** adds an eye button that collapses the panel to a 36px control and restores its details. Sqyre upload and server restart completed. Live GM checks confirmed mouse collapse/reopen, Enter activation, collapsed state surviving deck navigation, and the original five-PC list and controls returning on expansion. No browser warnings or errors were captured; character documents and scene data were not edited by this test.

Type checks, 50 documentation examples, ESLint, boolean naming and all module builds passed. The full suite passed 278 tests under the Windows sandbox; five release Git fixtures were blocked by MSYS permissions. Re-running their 12-test file outside the sandbox passed, yielding successful coverage of all 283 tests. Existing release ZIPs were retained. Archive SHA-256: `F4D88E71CDE1F2111D1EA5EB7F8FB4AB5927D639B0D04B947FEDBEA1973C9C9D`.

### Conditional elevation — 0.0.5, 13 December

Version **0.0.5** is installed on Sqyre. Full `npm run check` passed outside the Windows sandbox: 49 test files / 289 tests, strict type checks, 50 documentation examples, ESLint and boolean naming. Six new tests cover the three status IDs, status gain/loss, unrelated and combined statuses, Actor-less tokens, native formatting, saved disabled settings and placed/preview label refresh. `npm run build` passed for all three modules. Tweaks JavaScript is 19.07 kB (6.60 kB gzip), with no new runtime dependency.

Live GM checks confirmed default-on suppression, `+5 ft` appearing separately with Flying, Burrowing and Falling, and disappearing when each status was removed. Disabling the setting immediately restored native labels; enabling it suppressed them again. Testing used only the unlinked Matróz token `PnOFvkAXDNnP9QCn`, temporarily raised from relative elevation 0 to 5 on deck 04. All test statuses were removed, elevation was restored, the setting was left enabled, and navigation returned to deck 02.

Pre/post scene exports (`fvtt-Scene-siren-song-EyadqGiMSK85Y5DE (3).json` and `(4).json` in Downloads) compare **exactly equal**, including every token, Actor delta and metadata field. No player character sheet or ownership was edited. No browser warnings or errors were captured. Existing ZIPs were retained; SHA-256 of 0.0.5: `D6C5FE9450299A578DDAFCB7711437EA7C7735EBEDA05FD6F42697F08ACC5910`.

### Multilevel exploration — 13 December

The [multilevel QA report](multilevel-qa-2026-12-13.md) reproduces the unviewed-level recording failure on decks 05/06 using JustNop, Dahveed and megamate95. Viewed-level persistence, per-level isolation, shared history for a later player, and reversible Explored region behavior after reconnection passed. The two Actor-less test sources remain in Siren Song as requested; all five PC token sources are unchanged. Version remains 0.0.5; this QA did not implement a background recorder.
