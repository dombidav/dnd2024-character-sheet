# Getting started

[Wiki home](README.md) · [Architecture](architecture.md) · [Build and release](build-and-release.md)

## Install and verify

Use Node.js 24.14.1 or newer and npm 11 or newer. Run commands from the repository root:

```sh
node --version
npm --version
npm install
npm run check
npm run build
```

Use `npm ci` for a clean installation from the committed lockfile. Use npm for workspace/dependency changes and commit the resulting `package-lock.json`. All workspaces are private; their `0.0.0` versions are internal linking metadata.

`check` includes project typechecking, documentation example typechecking, ESLint/Prettier, boolean naming checks, and unit tests. `build` produces isolated browser artifacts for `paper-character-sheet`, `ship-vehicle-sheet`, and `echoes-of-mystra-tweeks`. For example:

```text
dist/paper-character-sheet/
├── module.json
└── scripts/main-<hash>.js
```

Use `npm run build:<module>` or `npm run test:<module>` to select one module. Enable [Ship Manifest](../packages/ship-vehicle-sheet/README.md) to create a Ship Actor. Echoes of Mystra Tweaks provides shared PC vision, GM preview, ruler LOS and reversible explored maps.

## Configure your module

Edit [the source manifest](../packages/paper-character-sheet/static/module.json): ID, title, description, and authors. Use a lowercase slug for the ID. The root [package version](../package.json) is the release version; the manifest's source `0.0.0` is replaced during builds.

The module ID is available through [module-id.ts](../packages/paper-character-sheet/src/module-id.ts). It is a named JSON re-export that Vite reduces to the consumed ID value, keeping unrelated manifest metadata out of runtime code.

```ts
import { SettingsUtils } from '@template/foundry-core';
import { MODULE_ID } from '../packages/paper-character-sheet/src/module-id.ts';

const verbose = SettingsUtils.withVerboseMode({ prefix: MODULE_ID });
export const settings = SettingsUtils.create(MODULE_ID, { ...verbose.schema });
```

This example only constructs the facade. Its explicit registration and initial cache read belong in [lifecycle handlers](lifecycle-and-features.md).

## Install into Foundry

Copy the **contents** of `dist/paper-character-sheet` into `<Foundry user data>/Data/modules/<module-id>`. Keep `module.json` at the module root and the entry point at the path declared by the manifest. Restart Foundry as needed, open a D&D 5e world, and enable the module under Manage Modules.

Choose **Paper Character Sheet** from the sheet configuration of a character actor. The visible module settings are listed below.

| Key | Scope | Default | UI |
| --- | --- | --- | --- |
| `isVerbose` | `client` | `false` | Verbose mode checkbox |
| `theme` | `client` | `'paper'` | Parchment / Dark dropdown |

See the [PoC guide](paper-sheet-poc.md) for live validation.

## Iterate

Edit source, run `npm run check`, rebuild, and reload Foundry. The template has no development server or HMR. Tests run in Node with narrow native mocks; verify actual in-app behavior against the supported host versions.

To add behavior, start in the [empty example feature](../packages/paper-character-sheet/src/features/example) and follow [the feature walkthrough](lifecycle-and-features.md). To distribute an artifact, use the [release workflow](build-and-release.md).
