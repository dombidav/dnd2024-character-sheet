import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import rootPackage from '../../package.json' with { type: 'json' };
import { createArchive } from '../release/archive.ts';
import { createManifest, verifyManifest } from '../release/manifest.ts';
import { npm } from '../release/process.ts';
import { createReleaseMetadata } from './metadata.ts';
import { getReleaseModule } from '../release/modules.ts';
import { type ReleaseModule } from '../release/types.js';
import {
    getVersionFiles,
    incrementModuleVersion,
    requireAllowedIncrement,
} from '../release/versioning.ts';

async function buildArchive(
    root: string,
    version: string,
    name: string,
    target: ReleaseModule,
) {
    const archive = resolve(root, 'releases', name);
    if (existsSync(archive))
        throw new Error(`Archive already exists: ${archive}`);
    npm(['run', `build:${target.key}`], root);
    const output = resolve(root, 'dist', target.key);
    await verifyManifest(output, version, target);
    await mkdir(resolve(root, 'releases'), { recursive: true });
    await createArchive(output, archive);
    return archive;
}

async function packageLocally(
    root: string,
    increment: 'patch' | 'minor',
    target: ReleaseModule,
) {
    requireAllowedIncrement(target, increment);
    const versionFiles = getVersionFiles(target).map((file) =>
        resolve(root, file),
    );
    const originals = await Promise.all(
        versionFiles.map((file) => readFile(file)),
    );
    try {
        const version = await incrementModuleVersion(root, increment, target);
        const { id } = createManifest(version, {}, target);
        const archive = await buildArchive(
            root,
            version,
            `${id}-${version}.zip`,
            target,
        );
        console.log(`Created ${archive}`);
    } catch (error) {
        await Promise.all(
            versionFiles.map((file, index) =>
                writeFile(file, originals[index]!),
            ),
        );
        throw error;
    }
}

try {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const [increment, key, ...extra] = process.argv.slice(2);
    if ((increment === 'patch' || increment === 'minor') && !extra.length) {
        await packageLocally(root, increment, getReleaseModule(key));
    } else if (
        increment === undefined &&
        key === undefined &&
        !extra.length &&
        process.env.GITHUB_REPOSITORY &&
        process.env.GITHUB_REF_NAME
    ) {
        const metadata = createReleaseMetadata(
            process.env.GITHUB_REPOSITORY,
            process.env.GITHUB_REF_NAME,
            rootPackage.version,
        );
        process.env.FOUNDRY_MANIFEST_URL = metadata.urls.manifest;
        process.env.FOUNDRY_DOWNLOAD_URL = metadata.urls.download;
        const archive = await buildArchive(
            root,
            metadata.manifest.version,
            metadata.archiveName,
            metadata.target,
        );
        if (process.env.GITHUB_OUTPUT) {
            const { appendFile } = await import('node:fs/promises');
            await appendFile(
                process.env.GITHUB_OUTPUT,
                `module=${metadata.target.key}\nchannel=${metadata.channelTag}\narchive=${archive}\nmanifest=dist/${metadata.target.key}/module.json\n`,
            );
        }
        console.log(
            `Created ${archive}\nManifest: ${metadata.manifest.manifest}`,
        );
    } else {
        throw new Error(
            'For a local ZIP, run npm run release:package -- <patch|minor> [module].',
        );
    }
} catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
}
