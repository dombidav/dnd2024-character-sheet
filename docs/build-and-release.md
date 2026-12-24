# Build and release

[Wiki home](README.md) · [Getting started](getting-started.md) · [Development checks](development-and-testing.md)

## Module targets

The repository builds four Foundry modules. Three support GitHub publication.

| CLI key / workspace directory | npm workspace | Output |
| --- | --- | --- |
| `paper-character-sheet` | `@template/paper-character-sheet` | `dist/paper-character-sheet` |
| `ship-vehicle-sheet` | `@template/ship-vehicle-sheet` | `dist/ship-vehicle-sheet` |
| `echoes-of-mystra-tweeks` | `@template/echoes-of-mystra-tweeks` | `dist/echoes-of-mystra-tweeks` |
| `foundry-mcp` | `@template/foundry-mcp` | `dist/foundry-mcp` |

Every module owns its manifest and runtime ID. The [build-time catalog](../scripts/release/modules.ts) selects release metadata; runtime modules do not import the catalog or one another. Ship Manifest adds a Ship Actor subtype. Echoes of Mystra Tweaks provides shared PC vision, GM preview, ruler LOS and reversible explored maps.

## Production build

```sh
npm run check
npm run build
npm run build:ship-vehicle-sheet
npm run test:ship-vehicle-sheet
```

`build` builds all four modules. `build:<module>` builds only the selected workspace. Each [Vite configuration](../packages/paper-character-sheet/vite.config.ts) uses the common [build helper](../scripts/build-module/build-module.ts) with its own root, source entry, static files, and output directory. Building one module never empties another module's output. Ordinary builds leave ZIPs and versions untouched.

Vite emits minified native ES2023 modules, content-hashed entry points, and generated `module.json`, without source maps or bundled Foundry runtime. Static assets come from that module's `static/`. Shared workspace source is tree-shaken. Empty module entry points contain no hooks, listeners, or library code. There is no development server, HMR, or watch build.

Copy `dist/<module>/` into `<Foundry user data>/Data/modules/<module-id>/` for manual installation. A distributable ZIP has the same files at its root, without an enclosing directory.

## Version ownership

| Location | Role |
| --- | --- |
| Root `package.json` | Release version for Paper. |
| Root `package-lock.json` | Root version metadata and dependency lock. |
| Workspace versions | Private `0.0.0` linking metadata; unchanged by releases. |
| Ship `static/module.json` version | Independent Ship release version. Begins at `0.0.1` and increases by patch only. |
| Tweaks `static/module.json` version | Independent version from `0.0.1`, patch increments for every ZIP. |
| Foundry MCP `static/module.json` version | Independent local version from `0.0.1`, patch increments for every ZIP. |
| Paper source manifest | Placeholder `0.0.0`; replaced during builds. |
| Each source manifest `id` | Authoritative ID for runtime namespaces, output manifests, and archive names. |

Versions are stable `major.minor.patch`, without leading zeros or prerelease labels. For example, Paper can be at `0.9.2` while Ship is at `0.0.1`. Packaging Ship next writes `0.0.2` to its manifest. The root version stays at `0.9.2`. Each release publishes only its selected module.

## Publish one module

Commit all changes and configure Git author identity first. A release requires a clean working tree including untracked files, an existing commit, and this repository as its Git root.

```sh
npm run publish:paper-character-sheet
npm run publish:ship-vehicle-sheet
npm run publish:echoes-of-mystra-tweeks
```

Run only the command for the intended module. Each defaults to a patch increment. `npm run publish` and omitted module arguments default to Paper Character Sheet for compatibility. These private packages are not published to npm.

For a different increment:

```sh
npm run release:patch -- ship-vehicle-sheet
npm run release:minor -- paper-character-sheet
npm run release:package -- patch echoes-of-mystra-tweeks
```

The [release script](../scripts/release/release.ts):

1. Resolves/validates the module before mutations, then checks Git root, cleanliness, branch/push policy, the module’s version, and target tag/archive availability. npm calculates the next version in an isolated temporary directory.
2. Runs the whole repository's `check` and only the selected module's production build, then rechecks tree, HEAD, and branch.
3. Increments the selected version. Ship and Tweaks update their source manifests. Paper uses `npm version --no-git-tag-version --ignore-scripts --workspaces=false`.
4. Rebuilds the selected module, verifies the manifest version, ID, and entry point, then exclusively creates `releases/<module-id>-<version>.zip`.
5. Commits the selected module’s version files, creates annotated `<module>-v<version>`, and pushes under the release configuration.

The tag-triggered workflow publishes only the selected module. Other module builds, ZIPs, tags, and update channels are untouched. A legacy `v<version>` tag still selects Paper Character Sheet; new commands always create module-prefixed tags.

## Release configuration

Edit and commit [release.config.ts](../release.config.ts):

```ts
import { type ReleaseConfig } from '../scripts/release/types.js';

export default {
    branch: 'main',
    shouldPushTag: true,
} satisfies ReleaseConfig;
```

| Configuration | Behavior |
| --- | --- |
| `branch: 'main'` (default) | Require/push main. Another literal requires/pushes that branch. |
| `branch: '*'` | Allow/push the current attached branch. |
| `branch: null` | Local-only: skip branch checks and all pushes, including tags. |
| `shouldPushTag: true` (default) | Push this release's tag with its branch. |
| `shouldPushTag: false` | Push only the branch; keep the annotated tag local. |

Remote selection follows `branch.<name>.pushRemote`, `remote.pushDefault`, and `branch.<name>.remote`, then origin or the sole configured remote. An ambiguous/missing remote fails before version changes. Non-null branches require attached HEAD. Branch and tag are pushed atomically with explicit refs and `--no-follow-tags`; there is no force push or implicit unrelated-tag upload. The selected branch is checked again before pushing. [Git push](https://git-scm.com/docs/git-push) documents atomic push behavior.

## Local ZIP packaging

```sh
npm run check
npm run release:package -- patch ship-vehicle-sheet
```

Use `patch` for Ship and Tweaks, and `patch` or `minor` for Paper. Every new local ZIP increments the selected version, including test builds. Keep earlier ZIPs and commit the updated Ship/Tweaks source manifest or Paper root version files as appropriate. An upload retry reuses its existing ZIP without rebuilding. Local packaging does not commit, tag, or push. Unknown targets fail before versioning. Version metadata is restored when local packaging fails.

The archive helper rejects symlinks, hidden/development files, TypeScript source, tests, source maps, dependency directories, and tool configs. It requires the manifest's declared script entry, refuses overwriting an archive, and removes incomplete writes. Git ignores ZIPs; `releases/.gitkeep` retains the directory.

For the [local Foundry MCP bridge](foundry-mcp.md), use `npm run release:package -- patch foundry-mcp` and commit the module's source manifest. The Node.js server runs separately from the ZIP. Release commands and GitHub tags exclude this module.

### Manual Sqyre upload

Run `npm run sqyre:prepare -- echoes-of-mystra-tweeks` from the repository root. This checks the existing ZIP against the current module version, prints its absolute path and copies it to the Windows clipboard. For a retry of an older ZIP, append the exact version, such as `0.0.11`.

For Echoes of Mystra, use the [game page](https://www.sqyre.app/games/echoes-of-mystra-6e06fb28) and [module set 14](https://www.sqyre.app/assets/modules?moduleSet=14). Stop the game if the license is busy. Once the module page is ready, select **Choose File**, paste the path into the file name field and click **Upload**. Verify the installed version before restarting the game.

The [Sqyre terms](https://www.sqyre.app/terms-and-conditions#prohibited-activities) restrict automated access. Keep the browser steps manual.

## Hosted update URLs

Ordinary builds omit update URLs unless both variables are supplied:

| Variable | Contract |
| --- | --- |
| `FOUNDRY_MANIFEST_URL` | Stable public HTTPS URL; may use `{id}`, must not use `{version}`. |
| `FOUNDRY_DOWNLOAD_URL` | Public HTTPS archive URL; must use `{version}`, may use `{id}`. |

```powershell
$env:FOUNDRY_MANIFEST_URL = 'https://example.com/modules/{id}/module.json'
$env:FOUNDRY_DOWNLOAD_URL = 'https://example.com/modules/{id}/{version}/{id}-{version}.zip'
npm run build:ship-vehicle-sheet
```

Replace the illustrative host with your real host. Literal module-specific URLs should only be used with a targeted build. The builder substitutes the module version and manifest ID, requires a dotted non-localhost hostname and no credentials, and validates syntax without fetching/uploading. `.env` files are not loaded. GitHub packaging supplies matching URLs automatically.

## GitHub Releases and independent installer URLs

[The existing release workflow](../.github/workflows/release.yml) listens only for `v*` and the three `<module>-v*` tag patterns. It uses Node 24, `npm ci`, the full `check`, then `release:package` in GitHub mode. Packaging validates the tag against the module’s version, builds only its module with GitHub update URLs, verifies its manifest, and creates its archive without incrementing versions, committing, or pushing Git refs.

Each versioned release has only that module's `module.json` and ZIP. Assets upload to a draft before publication. Published versioned assets are kept on retry; incomplete drafts can be completed. Each module has its own concurrency group to serialize its channel updates without cancelling another module's queued release.

GitHub's repository-wide Latest URL cannot represent three independent module versions. Therefore each module has a separate `<module>-latest` prerelease carrying only `module.json`. The workflow updates that mutable manifest **after** publishing the immutable versioned release. Its `download` field always targets the exact versioned ZIP. The channel tag is created automatically at the initial release commit and is not force-moved. It is an installer endpoint, not a source-version reference. Only its manifest asset is replaced on later releases.

For Ship version `1.2.3` in `OWNER/REPO`:

```json
{
  "version": "1.2.3",
  "manifest": "https://github.com/OWNER/REPO/releases/download/ship-vehicle-sheet-latest/module.json",
  "download": "https://github.com/OWNER/REPO/releases/download/ship-vehicle-sheet-v1.2.3/ship-vehicle-sheet-1.2.3.zip"
}
```

Share the stable `manifest` URL in Foundry's **Install Module → Manifest URL** field. Each module has its own channel; another module's release does not change it. The channel guard rejects mismatched IDs, malformed versions, and older retry versions. Equal-version retries are allowed.

Paper releases alone become repository Latest, preserving the existing `/releases/latest/download/module.json` installer URL. Existing Paper installations migrate to `paper-character-sheet-latest` on update. Ship and Tweeks versioned releases and all channel prereleases explicitly avoid Latest.

For manual installation, extract the attached versioned ZIP into `Data/modules/<module-id>/`. GitHub's automatic source archives are not installation packages.

### One-time setup

Enable GitHub Actions and allow checkout/setup-node actions. Repository policy must allow the job's `contents: write`; its built-in token needs no personal token or custom secret. Public Foundry installation requires publicly accessible release assets. Repository release immutability must allow the **channel prereleases** to remain mutable; versioned release assets are never replaced after publication. No Pages hosting or unrelated publishing automation is added.

### Retry and recovery

| Failure | Recovery |
| --- | --- |
| Preflight/check/build before versioning | Fix and retry; temporary calculation/build output is cleaned up. |
| After versioning, before commit | Review `git diff` and `git diff --cached`; metadata may remain changed. Complete or deliberately restore only the selected version files as the diagnostic explains. |
| Local package failure | Version files are restored; earlier ZIPs are preserved. |
| Tag creation after commit | Keep the valid ZIP/commit; create the missing tag as instructed without incrementing again. |
| Branch/tag push | Keep ZIP, commit, tag; retry explicit refs under configured atomic/no-follow-tags policy. |
| GitHub build/package/upload/channel update | Inspect the run and retry failed jobs. Draft assets can be completed; published versioned assets are preserved. If a newer channel version already exists, the guard rejects an older retry rather than downgrading installations. |

Do not run real releases/pushes merely to test tooling. Use isolated local repositories. Published versioned releases remain unchanged; corrections need a new version. Ordinary builds never change root version metadata.

Sources: [GitHub release asset links](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases), [GitHub CLI release creation](https://cli.github.com/manual/gh_release_create), [asset upload and replacement](https://cli.github.com/manual/gh_release_upload), and [Foundry module manifests](https://foundryvtt.com/article/module-development/).
