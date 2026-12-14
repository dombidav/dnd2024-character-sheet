# Echoes of Mystra Tweaks

Campaign vision and map utilities for Foundry **14.369–14.370** and D&D 5e **6.0.6–6.1.1**. The existing module ID remains `echoes-of-mystra-tweeks`.

## Setup

1. Enable the module and use **Configure PCs** in the bottom-left panel to choose the PC Actors. There is no automatic conversion based on friendliness or ownership. Existing token sight, ranges, senses, and Actor permissions remain unchanged.
2. Enable native **Token Vision** and use **Shared** Exploration Mode per scene. **Enable scene vision** applies both explicitly, preserving existing exploration.
3. Give PCs appropriate native token sight. New PC tokens receive sight by default. Existing tokens need the GM's configuration. A manually sighted NPC remains sighted without becoming a shared source.
4. Token configuration offers **Shared vision role**: inherit the Actor roster, explicitly PC, or explicitly NPC. Membership, sight, and ownership are separate concepts.

## Controls

- Native screen resolution, browser window size and display scaling error notifications are always suppressed for GMs and players while Tweaks is enabled, including after resizing. Other notifications and the native Support Details diagnostics remain available.
- With Tokenizer 2 3.1.0–3.1.3, player clients verify the editor's existing data folders with read-only browsing instead of trying to recreate them. This avoids Sqyre's startup directory-permission errors. A GM must create missing folders; upload permissions and Actor data remain unchanged.
- Use the panel's eye button to collapse it to a small icon or show its details again. The local choice survives level and scene changes until the page reloads. Collapsing the panel leaves shared vision and any active GM preview running; the amber preview border remains visible.
- Players share non-Hidden PC sight independently of selection or sheet permissions. Sources on other levels stay initialized; use native level navigation to see the corresponding deck. Each deck uses its own polygons and fog, preventing an upper deck revealing rooms below it. Native walls, illumination, senses and surface restrictions remain in effect. Connected player clients also record real PC sight on unviewed decks; switching decks first flushes pending history. GM preview never contributes to this recorder.
- GMs retain the normal view on plain selection. **Ctrl+click** a PC (Shift preserves multiple selection), or select a PC and press **Vision preview**. Preview always uses the entire eligible party. The panel lists sources and offers **Exit vision preview**. Scene changes close it; level changes within the scene preserve it. Preview never commits new fog exploration.
- The straight ruler adds an amber line, **Broken line of sight**, and a marker at the nearest blocking wall on the current segment. Native indexed wall collision respects doors. It ignores elevation and does not judge darkness, range, cover, or combat rules. Original distance labels remain.
- **Explored region** in scene **Visibility** makes every deck's map grey outside current sight. It is a shader baseline, never a permanent reveal. Actual exploration continues independently; turning it off removes only artificial knowledge. Unexplored areas are black and out-of-sight tokens stay hidden.
- **Conditional token elevation** in Game Settings is enabled by default for the world. Above-token elevation labels are shown only for Actors with an active `flying`, `burrowing` or `falling` status. Disabling restores native labels immediately. Actual elevation, movement and Actor data remain unchanged; native formatting and the suppression of zero relative elevation are preserved.
- Game Settings provides independent Shared Vision, PC sight defaults, GM preview, Ruler LOS feedback, and Exploration display switches. Ruler feedback and preview state are local.

## Development and releases

Lifecycle wiring stays in `src/main.ts`/`src/lifecycle.ts`; features and tests are grouped by concern. Runtime uses native CONFIG subclasses and hooks, with no external runtime dependencies, permission changes, polling, or custom network messages. Declaration bridges cover verified APIs missing from `@dfreds/foundry-types` 14.369.1. See [implementation notes](../../docs/echoes-of-mystra-tweeks/implementation.md).

```sh
npm run check
npm run build
npm run release:package -- patch echoes-of-mystra-tweeks
```

Tweaks owns its source manifest version, starting at **0.0.1**. Every new ZIP increments the patch, including test builds. Earlier ZIPs are retained. Upload retries reuse the existing archive. Paper's root version and Ship's independent version stay unchanged. See [build and release](../../docs/build-and-release.md).
