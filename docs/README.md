# Project wiki

This wiki covers the Paper Character Sheet, [Ship Manifest](../packages/ship-vehicle-sheet/README.md), [Echoes of Mystra Tweaks](../packages/echoes-of-mystra-tweeks/README.md), the shared utilities, and the workspace conventions. The PoC has been exercised in Foundry 14.370 and D&D 5e 6.1.1. The shared core contract remains based on D&D 5e 6.0.6. Development requires Node.js 24.14.1+ and npm 11+.

## Start here

| Goal | Page |
| --- | --- |
| Install, build, and run the module | [Getting started](getting-started.md) |
| Pair a local Foundry GM client with the MCP server | [Foundry MCP](foundry-mcp.md) |
| Run the Paper Character Sheet live checks | [PoC guide](paper-sheet-poc.md) |
| Run the full Paper Character Sheet manual regression suite | [Test cases](test-cases.md) |
| Choose the correct workspace and design a feature | [Architecture](architecture.md) |
| Understand initialization and the example feature scaffold | [Lifecycle and features](lifecycle-and-features.md) |
| Write declarations and follow naming/import conventions | [Types and conventions](types-and-conventions.md) |
| Run checks and add tests | [Development and testing](development-and-testing.md) |
| Understand development script/helper APIs | [Tooling reference](tooling-reference.md) |
| Create local releases, publish GitHub assets, or configure update URLs | [Build and release](build-and-release.md) |
| Diagnose lifecycle, settings, and toolchain problems | [Compatibility and troubleshooting](compatibility-and-troubleshooting.md) |

## API reference

| Layer | Reference |
| --- | --- |
| System-independent Foundry helpers | [Foundry core](foundry-core/README.md) |
| Typed hooks, custom events, cleanup | [Hooks](foundry-core/hooks.md) |
| Settings, choice unions, reset, cached lazy logging | [Settings and verbose mode](foundry-core/settings.md) |
| Canvas, scenes, UUID/document guards | [Canvas, scenes, and documents](foundry-core/canvas-scenes-documents.md) |
| Reusable D&D 5e helpers | [D&D 5e core](dnd5e-core/README.md) |
| Actor guards and token identity | [Actors and tokens](dnd5e-core/actors-and-tokens.md) |
| Identifier indexes and activities | [Items and activities](dnd5e-core/items-and-activities.md) |
| Encounter state and ownership | [Combat and permissions](dnd5e-core/combat-and-permissions.md) |
| Conditions and active effects | [Effects](dnd5e-core/effects.md) |
| Prepared statistics and resource snapshots | [Abilities and resources](dnd5e-core/abilities-and-resources.md) |
| Every named core declaration, with scope and examples | [Type catalog](type-catalog.md) |

Each utility reference lists every function in its namespaces, explains edge cases and cost, and supplies examples. The type catalog also includes declaration support types that are not exported from package roots; their inclusion documents the implementation rather than recommending internal imports.

## How to read examples

- `ts`/`typescript` fenced blocks are independently typechecked by `npm run check:examples`, including their actual imports. They are not executed by that command.
- Foundry-dependent examples run inside the host after the appropriate lifecycle phase. A successful typecheck does not simulate a world, canvas, permissions, or D&D rules.
- Examples use the real `@template/*` workspace names. Relative imports resolve from the document containing them; adapt those paths when copying into a feature.
- Inline snippets in tables show contextual usage. Complete import/lifecycle examples live in the linked guides.
- Source links are repository-relative. Keep this wiki with the repository when sharing it.

The module registers `isVerbose` and `theme`. The entry point, lifecycle handlers, and settings are under [packages/paper-character-sheet/src](../packages/paper-character-sheet/src). See [AGENTS.md](../AGENTS.md) for contributor instructions.

In **Inventory**, use **All items** for a searchable list with location tags or **Manage inventory** for the container view. **Move to** can move part of a stack. **Carried gear** equips an item and applies the easy-access limits. **Unpacked gear** and containers still count toward encumbrance. **Item tools** opens the native controls for workflows such as identification and attunement.

The active GM automatically provisions a private **Chest** for each world character. Only character owners and GMs can access it from Paper. Chest transfers preserve nested containers and remove equipment and attunement from the stored items. Retrieve an item to use it or attune to it again. See [manual cases STORE-01 through STORE-03](test-cases.md#store-01-view-and-manage-containers).
