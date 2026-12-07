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

Preview loads player-only fog with the canvas temporarily hidden, suppresses commits, and resets on scene changes. Level changes preserve preview. Panel listeners use an AbortController released on teardown. CONFIG adapters are installed once and delegate when inactive. Native exploration records the displayed level; this module does not add a background fog renderer for unviewed levels.

The ruler tests one segment only during native refresh. Wall events can refresh it; there is no idle scan. Its reused graphics and label are destroyed with the ruler. No chat or cursor-movement notifications are emitted.

Two shader uniforms control exploration. The scene flag applies on every visited level and later connections. Disabling it or the feature changes the shader without resetting actual history.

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

The live session had only the GM connected. Separate player clients, sheet-access restrictions, late joins, and the complete A/B/C historical-fog scenario were not verified live. Ruler collision, nearest marker, last-segment selection and cleanup are covered by automated tests; browser drags ended before a visible active measurement could be inspected. These are verification limits, not claims of live acceptance.
