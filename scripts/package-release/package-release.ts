import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import rootPackage from '../../package.json' with { type: 'json' };
import { createArchive } from '../release/archive.ts';
import { createManifest, verifyManifest } from '../release/manifest.ts';
import { npm } from '../release/process.ts';
import { createReleaseMetadata } from './metadata.ts';

async function buildArchive(root: string, version: string, name: string) {
    const archive = resolve(root, 'releases', name);
    if (existsSync(archive))
        throw new Error(`Archive already exists: ${archive}`);
    npm(['run', 'build'], root);
    const output = resolve(root, 'dist/module');
    await verifyManifest(output, version);
    await mkdir(resolve(root, 'releases'), { recursive: true });
    await createArchive(output, archive);
    return archive;
}

async function packageLocally(root: string, increment: 'patch' | 'minor') {
    const versionFiles = ['package.json', 'package-lock.json'].map((file) =>
        resolve(root, file),
    );
    const originals = await Promise.all(
        versionFiles.map((file) => readFile(file)),
    );
    try {
        const version = npm(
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
        const { id } = createManifest(version);
        const archive = await buildArchive(
            root,
            version,
            `${id}-${version}.zip`,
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
    const [increment, ...extra] = process.argv.slice(2);
    if ((increment === 'patch' || increment === 'minor') && !extra.length) {
        await packageLocally(root, increment);
    } else if (
        increment === undefined &&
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
            rootPackage.version,
            metadata.archiveName,
        );
        console.log(
            `Created ${archive}\nManifest: ${metadata.manifest.manifest}`,
        );
    } else {
        throw new Error(
            'For a local ZIP, run npm run release:package -- patch or npm run release:package -- minor.',
        );
    }
} catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
}
