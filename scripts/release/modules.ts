import paperManifest from '../../packages/paper-character-sheet/static/module.json' with { type: 'json' };
import shipManifest from '../../packages/ship-vehicle-sheet/static/module.json' with { type: 'json' };
import tweaksManifest from '../../packages/echoes-of-mystra-tweeks/static/module.json' with { type: 'json' };
import mcpManifest from '../../packages/foundry-mcp/static/module.json' with { type: 'json' };
import { type ReleaseModule } from './types.js';

/** Build-time catalog; module runtime code imports only its own manifest. */
export const releaseModules: readonly ReleaseModule[] = [
    { key: 'paper-character-sheet', manifest: paperManifest },
    {
        key: 'foundry-mcp',
        manifest: mcpManifest,
        hasIndependentVersion: true,
        isLocalOnly: true,
    },
    {
        key: 'ship-vehicle-sheet',
        manifest: shipManifest,
        hasIndependentVersion: true,
    },
    {
        key: 'echoes-of-mystra-tweeks',
        manifest: tweaksManifest,
        hasIndependentVersion: true,
    },
];

/** Resolve a CLI target before any version, filesystem, or Git mutations. */
export function getReleaseModule(key = 'paper-character-sheet'): ReleaseModule {
    const target = releaseModules.find((module) => module.key === key);
    if (!target) throw new Error(`Unknown module: ${key}`);
    return target;
}

/** Accept module-specific stable tags and legacy character-sheet v<version> tags. */
export function getTaggedModule(tag: string, version: string): ReleaseModule {
    const target = releaseModules.find(
        (module) =>
            !module.isLocalOnly &&
            tag === `${module.key}-v${getModuleVersion(module, version)}`,
    );
    if (target) return target;
    if (tag === `v${version}`) return getReleaseModule();
    throw new Error(
        `Release tag ${tag} must match the selected module's published version.`,
    );
}

export function getModuleVersion(
    target: ReleaseModule,
    rootVersion: string,
): string {
    return target.hasIndependentVersion ? target.manifest.version : rootVersion;
}
