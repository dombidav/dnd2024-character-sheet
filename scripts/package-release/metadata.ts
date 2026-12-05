import { createManifest } from '../release/manifest.ts';
import { getModuleVersion, getTaggedModule } from '../release/modules.ts';

/**
 * Validate a stable release tag against the root version and derive public GitHub asset URLs.
 *
 * @example
 * const metadata = createReleaseMetadata('owner/repository', 'v1.2.3', '1.2.3');
 */
export function createReleaseMetadata(
    repository: string,
    tag: string,
    version: string,
) {
    if (
        !/^[a-zA-Z0-9][a-zA-Z0-9-]*\/[a-zA-Z0-9_.-]+$/.test(repository) ||
        repository.endsWith('/.') ||
        repository.endsWith('/..')
    ) {
        throw new Error('GITHUB_REPOSITORY must be an owner/repository name.');
    }
    const target = getTaggedModule(tag, version);
    const moduleVersion = getModuleVersion(target, version);
    const channelTag = `${target.key}-latest`;
    const base = `https://github.com/${repository}/releases`;
    const urls = {
        manifest: `${base}/download/${channelTag}/module.json`,
        download: `${base}/download/${tag}/{id}-{version}.zip`,
    };
    const manifest = createManifest(moduleVersion, urls, target);
    return {
        target,
        channelTag,
        urls,
        manifest,
        archiveName: `${manifest.id}-${manifest.version}.zip`,
    };
}
