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

## Resolution notifications

At `init`, Tweaks extends the configured [`CONFIG.ui.notifications` class](https://foundryvtt.com/api/v14/classes/foundry.applications.ui.Notifications.html), before native UI creation and usability detection. Installed v14 source passes `ERROR.RESOLUTION.Screen`, `ERROR.RESOLUTION.Scale`, or `ERROR.RESOLUTION.Window` to `notify` on startup and debounced window resizing. The override returns an inactive notification handle for exactly these keys before localization, console logging or queuing. It preserves the configured base class for every other message, including browser/WebGL errors. There is no polling, new listener, timer or DOM scan. [`ClientIssues`](https://foundryvtt.com/api/v14/classes/foundry.helpers.ClientIssues.html) continues tracking resolution in Support Details; only the popup/log emission is suppressed. This applies automatically to every connected GM/player with the module enabled and does not change window dimensions or rendering settings.

Validation on 14 December 2026: unit coverage verifies all three keys, repeated emissions and unrelated notifications. A separate local harness ran the installed v14.369 `ClientIssues` and `Notifications` classes with lightweight DOM stubs: each screen/scaling/window case passed native startup plus ten resize callbacks without queuing or logging; native `remove`/`has` accepted suppressed handles, and an unrelated error rendered and retained its normal lifecycle. This is native-source integration verification, not a live Sqyre browser test.

Live Sqyre 0.0.9 verification on 14 December 2026: JustNop, Dahveed and megamate95 each reloaded at a measured 800 × 600 viewport with no resolution toast or corresponding console error. Resizes through 640 × 480, 1280 × 900 and back to 800 × 600 passed for the players; the GM also passed 480 × 320. Native Support & Issues → Client Issues still reported the measured 800 × 600 restriction in all three sessions, proving native detection remained active. Tokenizer's independent directory errors remained visible. The existing ZIP was reused for deployment; no repackaging was required.

## Tokenizer folder compatibility

The player startup error `Players are unable to create directory in this source` was reproduced with Tokenizer 2 3.1.0. Browser console entries pair each native error with `Tokenizer 2 | WARN > StorageHelper.createDirectory: Unable to create directory in this source`. The [official 3.1.0 archive](https://artifacts.ddb.mrprimate.co.uk/tokenizer/7fgh734/3.1.0/module.json) and [3.1.3 archive](https://artifacts.ddb.mrprimate.co.uk/tokenizer/7fgh734/3.1.3/module.json) both show `verifyModuleFolders` running on any client with `FILES_UPLOAD`. It calls `StorageHelper.verifyPath`, which unconditionally tries to create each path component and catches the resulting failures. Existing directories do not prevent those rejected requests.

Tweaks adapts only active Tokenizer 2 versions 3.1.0–3.1.3. During explicit initialization it wraps the captured native FilePicker constructor's static `createDirectory`. Non-GM `data` requests for Tokenizer's configured eight save locations, their parents, wildcard PC/NPC subfolders and the two native cache/mask folders use [`FilePicker.browse`](https://foundryvtt.com/api/v14/classes/foundry.applications.apps.FilePicker.html) instead. The native browse rejection remains available for missing/inaccessible folders. GM creation, unrelated paths, external storage and uploads delegate unchanged. Current settings are read only on these cold file-operation calls, so changing a location needs no cache invalidation listener. No polling, permission writes, notification filtering or Actor changes are added.

Live acceptance on 14 December 2026: 0.0.10 installed in Sqyre module set 14 with Tokenizer 2 still at 3.1.0. The host now reports Foundry 14.371 and D&D 5e 6.1.2. Dahveed and megamate95 each joined, fully loaded Siren Song, and reloaded at a measured 800 × 600 viewport: the notification container was empty and their error/warning console logs were empty. Resizing through 640 × 480 and 1280 × 900 also produced no directory or resolution errors. JustNop passed the same startup/resize checks with empty error/warning logs. The earlier 0.0.9 sessions had consistently reproduced the directory errors with paired Tokenizer warnings. All 313 unit tests, strict types, lint, 50 documentation examples and the three production builds pass. Actor sheets, ownership, permissions and scene documents were not edited; no token-image save was attempted. Temporary test clients were closed, viewport overrides reset, and the server left on.

## State and cost

The PC roster is a GM-owned setting of Actor IDs; token flags override membership. Existing documents are never migrated in bulk. New-token defaults use a synchronous source update, without competing multi-client writes. Actor ownership is never updated.

Every eligible PC remains a native source across levels, including after canvas rebuilds. Native `TokenDocument.viewed` normally excludes other decks entirely; the adapter retains PC objects for their sources while preserving native level inclusion for their meshes and emitted lights. Rendered polygons are confined to their deck; detection retains native senses and surface collision. Source updates follow document/perception events. Selection-induced source reinitializations are skipped because selection cannot change party membership. Native UI, sounds and occlusion still refresh.

Preview loads player-only fog with the canvas temporarily hidden, suppresses commits, and resets on scene changes. Level changes preserve preview. The panel's eye button hides or shows the details locally without changing vision or preview state. Its collapsed state survives canvas rebuilds for the page session; the amber preview border stays visible. It uses the existing delegated click listener, with no additional subscription, setting write or canvas refresh. Panel listeners use an AbortController released on teardown. CONFIG adapters are installed once and delegate when inactive. Native exploration records the displayed level. Since 0.0.6, a connected player also records native PC vision polygons on unviewed decks into separate render textures. No canvas level or scene view is changed to capture them.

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

### Background exploration recorder � 0.0.6�0.0.8

The recorder runs on `visibilityRefresh` and `canvasReady`, only for non-GM clients with Shared Vision, Token Vision and native Shared exploration enabled. It reuses initialized native PC vision polygons, masks light perception by native illumination, and excludes Hidden, blinded and preview sources. Native source and document adapters retain off-deck light geometry while excluding its meshes from the displayed deck. Native global-light activation and darkness-region polygons are evaluated separately for each recorded deck. Actor data and ownership are never written.

Each dirty deck has a cumulative history texture and reusable graphics; one scratch observation texture is reused across decks and animation frames. Observation snapshots happen synchronously, so coalescing storage does not skip intermediate positions. Geometry signatures skip unchanged sources and decks. One two-second timer exists only while there are pending observations; there is no polling. Extraction and persistence are serialized. Before canvas teardown, native FogManager.clear waits for pending background writes. A native fog reset invalidates queued work, cancels its timer and releases resources after in-flight extraction completes.

Persistence queries native FogExploration with an explicit scene/level/user triple, rather than the view-dependent native `load`. Each save unions existing non-GM player history for that level with the new observations before updating the current player's native document using `loadFog: false, share: true`. It requests all shared histories, including older observations, to avoid dropping another player's history when the newest document changes. The GM's private fog, other decks and the artificial Explored region baseline are excluded. Recording requires a connected player client, like the player's ordinary native exploration. No custom socket channel or scene history flag is introduced.

Native API references: [FogManager](https://foundryvtt.com/api/v14/classes/foundry.canvas.perception.FogManager.html), [FogExploration](https://foundryvtt.com/api/v14/classes/foundry.documents.FogExploration.html). Explicit-level query options and native graphics composition were additionally checked against installed v14.369 client source. The declarations bridge only verified v14 APIs absent from the installed declaration package.

Version 0.0.6 was packaged and uploaded as a test build. A subsequent source-lifecycle review found that native update IDs restart when a source is recreated. Version 0.0.7 adds weakly held source identities to cache keys, with a regression test. Both ZIPs are retained. Live player startup on 0.0.7 exposed a missing native collection registration before updating queried FogExploration documents. Version 0.0.8 adds the same registration as native FogExploration.load and extends the persistence regression test to enforce it. It also uses the verified v14 TextureExtractor.destroy method to unregister the renderer runner and terminate its worker during cleanup.

Automated validation: 50 test files / 301 tests, strict workspace types, 50 independently compiled documentation examples, ESLint and boolean naming. New tests cover rapid consecutive observations, deck isolation, preserved player history, GM exclusion, light-perception masking, global illumination, reset during an asynchronous query, observations arriving during extraction, source recreation, and resource cleanup. The all-module production build also passed; Tweaks JavaScript is 27.41 kB (8.85 kB gzip), with no added runtime dependency. Live acceptance is recorded separately after deployment.

The [14 December live QA report](background-exploration-qa-2026-12-14.md) accepts installed **0.0.8** after independent Dahveed and megamate95 tests on opposite unviewed decks, per-level isolation, reload and cross-user persistence, and Explored region reversal. The pre/post exports confirm that the original Matr�z token is exactly unchanged. Token Vision and two new Actor-less QA tokens are the only content changes to the scene. No player Actor sheet or ownership was edited.
