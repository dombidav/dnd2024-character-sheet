# Foundry D&D 5e modules

A private npm monorepo for Foundry VTT v14 and D&D 5e:

| Module workspace | Status | Foundry ID |
| --- | --- | --- |
| [paper-character-sheet](packages/paper-character-sheet) | Existing responsive character sheet, native rolls/item actions, inventory and Chest integration | `paper-character-sheet` |
| [ship-vehicle-sheet](packages/ship-vehicle-sheet) | Ship Manifest Actor and ship management sheet | `ship-vehicle-sheet` |
| [echoes-of-mystra-tweeks](packages/echoes-of-mystra-tweeks) | Shared PC vision, GM preview, ruler LOS and reversible explored maps | `echoes-of-mystra-tweeks` |
| [foundry-mcp](packages/foundry-mcp) | [Local GM pairing, diagnostics and document operations](docs/foundry-mcp.md) | `foundry-mcp` |

The existing character sheet moved from `packages/module`; its Foundry ID, settings namespace, templates, and runtime behavior are preserved. Ship Manifest adds a separate Ship Actor type for the Overview, Crew, Cargo & Passengers, and Log workflows. Echoes of Mystra Tweaks adds campaign vision utilities; its existing ID retains the spelling “tweeks”.

See the [wiki](docs/README.md), [character-sheet PoC guide](docs/paper-sheet-poc.md), and [manual test cases](docs/test-cases.md).

## Install and check

Use Node.js 24.14.1+ and npm 11+. All packages are private; no npm registry publication is configured.

```sh
npm ci
npm run check
npm run build
```

`check` runs strict TypeScript checks for tooling and every workspace, independently compiles documentation examples, runs ESLint/Prettier and boolean naming checks, and executes Vitest tests. `build` produces separate bundles and generated manifests under `dist/<module>/`. It does not create ZIPs or change versions.

## Module commands

Run commands from the repository root:

| Module | Build | Test | Publish patch release |
| --- | --- | --- | --- |
| Paper Character Sheet | `npm run build:paper-character-sheet` | `npm run test:paper-character-sheet` | `npm run publish:paper-character-sheet` |
| ShipVehicleSheet | `npm run build:ship-vehicle-sheet` | `npm run test:ship-vehicle-sheet` | `npm run publish:ship-vehicle-sheet` |
| EchoesOfMystraTweeks | `npm run build:echoes-of-mystra-tweeks` | `npm run test:echoes-of-mystra-tweeks` | `npm run publish:echoes-of-mystra-tweeks` |
| Foundry MCP | `npm run build:foundry-mcp` | `npm run test:foundry-mcp` | Local ZIP only |

Each module's own `package.json` exposes `build`, `test`, `typecheck`, and `publish`. Empty scaffolds pass the targeted test command without fabricated test cases. The root `test` runs all workspace and tooling tests; `test:watch` enables Vitest watch mode.

Publishing checks the whole repository, builds/packages only the selected module, increments and commits the selected module’s version metadata, creates `<module>-v<version>`, and pushes according to [release.config.ts](release.config.ts). The tag-triggered [workflow](.github/workflows/release.yml) publishes only that module. `npm run publish` defaults to Paper Character Sheet. These are `npm run publish` scripts, not `npm publish`.

Choose a different increment or create a local ZIP:

```sh
npm run release:minor -- paper-character-sheet
npm run release:package -- patch echoes-of-mystra-tweeks
npm run release:package -- patch ship-vehicle-sheet
```

Omitting the module defaults to Paper Character Sheet for compatibility. Every new local ZIP increments its release version and preserves earlier ZIPs. Ship Manifest and Tweaks start at `0.0.1`, accept patch releases only, and own their source manifest versions. Paper uses the root `package.json` and `package-lock.json`. Retry uploads with the existing archive.

## Workspace boundaries

| Workspace | Responsibility | Allowed workspace dependencies |
| --- | --- | --- |
| `@template/foundry-core` | System-independent Foundry helpers and types | None |
| `@template/dnd5e-core` | Stable, stateless D&D 5e helpers and types | foundry-core |
| `@template/module-common` | Shared project-specific functionality | Both core packages |
| The four module workspaces | Independent manifests, lifecycle, settings, UI, features | All three shared packages; no other module |
| `@template/foundry-mcp-server` | Local Node.js MCP server | module-common |

Shared packages export TypeScript source for tree-shaking and perform no automatic initialization. Workspace versions stay `0.0.0` as internal link metadata. Use npm-compatible dependency versions; never `workspace:*`. Extend modules downstream; changes to `dnd5e-core` require a concrete, documented need. See [architecture](docs/architecture.md) and [contributor instructions](AGENTS.md).

## Module layout

Each module owns `src/main.ts`, `src/lifecycle.ts`, `src/module-id.ts`, `src/features/<feature>/`, `static/module.json`, and mirrored `tests/features/<feature>/`. Keep interfaces/type aliases in dedicated `.d.ts` files and use inline type imports with `.js` declaration specifiers. The manifest owns its ID; shared workspaces never own module IDs or mutable module settings instances.

Put distributable assets under the module's `static/` directory. [The shared Vite configuration](scripts/build-module/build-module.ts) emits minified ES2023 modules with content-hashed entry points, no source maps, and no bundled Foundry runtime. There is no development server, HMR, UI framework, or polling infrastructure. The build-time [catalog](scripts/release/modules.ts) registers modules; runtime code never imports it.

Copy `dist/<module>/` into `<Foundry user data>/Data/modules/<module-id>/` for manual testing. Rebuild and reload Foundry after changes. Tests use narrow Foundry mocks and do not replace live host validation.

## Independent releases and updates

Each versioned GitHub release contains one module's `module.json` and `<module-id>-<version>.zip`. A separate `<module>-latest` prerelease carries only its mutable update manifest; that manifest points at the immutable versioned ZIP. This keeps Foundry update URLs independent of whichever module was published most recently:

```text
https://github.com/OWNER/REPO/releases/download/ship-vehicle-sheet-latest/module.json
```

The workflow keeps the legacy character-sheet `/releases/latest/download/module.json` URL working by marking only character-sheet versions as GitHub Latest. Existing installations migrate to the character-sheet-specific channel on their next update. New module releases do not become repository Latest.

Configure branch/tag pushes in [release.config.ts](release.config.ts). Defaults require/push `main` and push the selected tag atomically. `branch: null` disables all pushes; `branch: '*'` allows the current branch; `shouldPushTag: false` keeps tags local. Publishing requires committed changes, a clean tree, configured Git identity, enabled GitHub Actions, and permitted `contents: write` for its built-in token. Public Foundry installer URLs need publicly accessible assets.

For custom hosting, set both `FOUNDRY_MANIFEST_URL` (stable HTTPS, may use `{id}`) and `FOUNDRY_DOWNLOAD_URL` (HTTPS, must use `{version}`, may use `{id}`). Build one module when using literal module-specific URLs. Ordinary builds omit update URLs, and `.env` files are not loaded.

See [build, release, installer URLs, and recovery](docs/build-and-release.md) for the full workflow and [development and testing](docs/development-and-testing.md) for test placement, lint, documentation checks, and verification guidance.
