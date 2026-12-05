import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { getReleaseModule } from './modules.ts';
import { type ReleaseModule, type ReleaseUrls } from './types.js';

export function createManifest(
    version: string,
    urls: ReleaseUrls = {},
    target: ReleaseModule = getReleaseModule(),
) {
    const sourceManifest = target.manifest;
    if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
        throw new Error(
            `Expected a stable semver version, received: ${version}`,
        );
    }
    if (!/^[a-z][a-z0-9-]*$/.test(sourceManifest.id)) {
        throw new Error('The module ID must be a lowercase slug.');
    }
    if (Boolean(urls.manifest) !== Boolean(urls.download)) {
        throw new Error(
            'Configure both FOUNDRY_MANIFEST_URL and FOUNDRY_DOWNLOAD_URL, or neither.',
        );
    }

    const manifest: typeof sourceManifest & ReleaseUrls = {
        ...sourceManifest,
        version,
    };
    if (urls.manifest && urls.download) {
        for (const [field, template] of Object.entries(urls)) {
            if (!template) continue;
            if (field === 'manifest' && template.includes('{version}')) {
                throw new Error(
                    'The manifest URL must be stable across versions.',
                );
            }
            if (field === 'download' && !template.includes('{version}')) {
                throw new Error('The download URL must include {version}.');
            }
            const url = new URL(
                template
                    .replaceAll('{version}', version)
                    .replaceAll('{id}', sourceManifest.id),
            );
            if (
                url.protocol !== 'https:' ||
                !url.hostname.includes('.') ||
                url.hostname === 'localhost' ||
                url.username ||
                url.password
            ) {
                throw new Error(
                    'Release URLs must be public HTTPS URLs without credentials.',
                );
            }
            if (field === 'manifest') manifest.manifest = url.href;
            if (field === 'download') manifest.download = url.href;
        }
    }
    return manifest;
}

export async function verifyManifest(
    directory: string,
    version: string,
    target: ReleaseModule = getReleaseModule(),
) {
    const manifest: unknown = JSON.parse(
        await readFile(resolve(directory, 'module.json'), 'utf8'),
    );
    const entry = getBuiltEntryPoint(manifest);
    if (
        !manifest ||
        typeof manifest !== 'object' ||
        !('version' in manifest) ||
        manifest.version !== version ||
        !('id' in manifest) ||
        manifest.id !== target.manifest.id ||
        !entry
    ) {
        throw new Error(
            'Built module manifest does not match the release version, ID, or entry point.',
        );
    }
    await readFile(resolve(directory, entry));
}

export function getBuiltEntryPoint(manifest: unknown): string | undefined {
    if (!manifest || typeof manifest !== 'object' || !('esmodules' in manifest))
        return;
    const { esmodules } = manifest;
    if (!Array.isArray(esmodules) || esmodules.length !== 1) return;
    const [path]: unknown[] = esmodules;
    if (
        typeof path === 'string' &&
        /^scripts\/main(?:-[a-zA-Z0-9_-]+)?\.js$/.test(path)
    )
        return path;
}
