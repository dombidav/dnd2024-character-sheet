import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { releaseModules } from '../release/modules.ts';
import { createManifest } from '../release/manifest.ts';

/** Read the module identity and validated stable version from untrusted manifest JSON. */
function readChannelManifest(manifest: unknown) {
    if (
        !manifest ||
        typeof manifest !== 'object' ||
        !('id' in manifest) ||
        !('version' in manifest) ||
        typeof manifest.id !== 'string' ||
        typeof manifest.version !== 'string'
    )
        throw new Error('Invalid channel manifest.');
    const target = releaseModules.find(
        (module) => module.manifest.id === manifest.id,
    );
    if (!target) throw new Error('Unknown channel module ID.');
    createManifest(manifest.version, {}, target);
    return { id: manifest.id, version: manifest.version };
}

/** Refuse malformed manifests, cross-module updates, and retries that downgrade a channel. */
export function validateChannelUpdate(current: unknown, next: unknown): void {
    const previousManifest = readChannelManifest(current);
    const nextManifest = readChannelManifest(next);
    if (previousManifest.id !== nextManifest.id)
        throw new Error("Cannot update another module's channel.");
    const previous = previousManifest.version.split('.').map(Number);
    const upcoming = nextManifest.version.split('.').map(Number);
    for (let index = 0; index < 3; index++) {
        if (upcoming[index]! < previous[index]!)
            throw new Error('Refusing to downgrade the module update channel.');
        if (upcoming[index]! > previous[index]!) return;
    }
}

if (
    process.argv[1] &&
    pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
    const [current, next, ...extra] = process.argv.slice(2);
    if (!current || !next || extra.length)
        throw new Error('Expected current and next manifest paths.');
    validateChannelUpdate(
        JSON.parse(await readFile(current, 'utf8')),
        JSON.parse(await readFile(next, 'utf8')),
    );
}
