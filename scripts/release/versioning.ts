import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { npm } from './process.ts';
import { type ReleaseModule } from './types.js';

export function getVersionFiles(target: ReleaseModule): string[] {
    return target.hasIndependentVersion
        ? [`packages/${target.key}/static/module.json`]
        : ['package.json', 'package-lock.json'];
}

export function requireAllowedIncrement(
    target: ReleaseModule,
    increment: string,
): void {
    if (target.hasIndependentVersion && increment !== 'patch') {
        throw new Error(`${target.key} currently accepts only patch releases.`);
    }
}

export async function incrementModuleVersion(
    root: string,
    increment: string,
    target: ReleaseModule,
): Promise<string> {
    requireAllowedIncrement(target, increment);
    if (!target.hasIndependentVersion) {
        return npm(
            [
                'version',
                increment,
                '--no-git-tag-version',
                '--ignore-scripts',
                '--workspaces=false',
            ],
            root,
            true,
        ).replace(/^v/, '');
    }
    const path = resolve(root, getVersionFiles(target)[0]!);
    const manifest: unknown = JSON.parse(await readFile(path, 'utf8'));
    if (
        !manifest ||
        typeof manifest !== 'object' ||
        !('version' in manifest) ||
        typeof manifest.version !== 'string' ||
        !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(manifest.version)
    ) {
        throw new Error(
            'Expected a stable module version in the source manifest.',
        );
    }
    const [major, minor, patch] = manifest.version.split('.');
    const version = `${major}.${minor}.${BigInt(patch!) + 1n}`;
    await writeFile(
        path,
        `${JSON.stringify({ ...manifest, version }, null, 4)}\n`,
    );
    return version;
}
