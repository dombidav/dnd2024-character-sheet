import { describe, expect, it } from 'vitest';
import sourceManifest from '../../../packages/paper-character-sheet/static/module.json' with { type: 'json' };
import shipManifest from '../../../packages/ship-vehicle-sheet/static/module.json' with { type: 'json' };
import tweaksManifest from '../../../packages/echoes-of-mystra-tweeks/static/module.json' with { type: 'json' };
import { createReleaseMetadata } from '../metadata.ts';

describe('GitHub release metadata', () => {
    it('derives matching manifest and archive URLs from the current repository and tag', () => {
        const metadata = createReleaseMetadata(
            'my-team/my-module',
            'v1.2.3',
            '1.2.3',
        );
        expect(metadata.archiveName).toBe(`${sourceManifest.id}-1.2.3.zip`);
        expect(metadata.manifest).toMatchObject({
            id: sourceManifest.id,
            version: '1.2.3',
            manifest:
                'https://github.com/my-team/my-module/releases/download/paper-character-sheet-latest/module.json',
            download: `https://github.com/my-team/my-module/releases/download/v1.2.3/${sourceManifest.id}-1.2.3.zip`,
        });
    });

    it.each(['paper-character-sheet'])(
        'isolates the %s release, update channel, and archive',
        (key) => {
            const metadata = createReleaseMetadata(
                'owner/repo',
                `${key}-v1.2.3`,
                '1.2.3',
            );
            expect(metadata.target.key).toBe(key);
            expect(metadata.channelTag).toBe(`${key}-latest`);
            expect(metadata.manifest).toMatchObject({
                id: key,
                manifest: `https://github.com/owner/repo/releases/download/${key}-latest/module.json`,
                download: `https://github.com/owner/repo/releases/download/${key}-v1.2.3/${key}-1.2.3.zip`,
            });
        },
    );

    it('uses the independent Ship version even when the root release is different', () => {
        const tag = `ship-vehicle-sheet-v${shipManifest.version}`;
        const metadata = createReleaseMetadata('owner/repo', tag, '1.2.3');
        expect(metadata.manifest.version).toBe(shipManifest.version);
        expect(metadata.manifest.download).toBe(
            `https://github.com/owner/repo/releases/download/${tag}/ship-vehicle-sheet-${shipManifest.version}.zip`,
        );
        expect(() =>
            createReleaseMetadata(
                'owner/repo',
                'ship-vehicle-sheet-v1.2.3',
                '1.2.3',
            ),
        ).toThrow('must match');
    });

    it('uses the independent Tweaks version even when Paper is on a different release', () => {
        const tag = `echoes-of-mystra-tweeks-v${tweaksManifest.version}`;
        const metadata = createReleaseMetadata('owner/repo', tag, '1.2.3');
        expect(metadata.manifest.version).toBe(tweaksManifest.version);
        expect(metadata.manifest.download).toBe(
            `https://github.com/owner/repo/releases/download/${tag}/echoes-of-mystra-tweeks-${tweaksManifest.version}.zip`,
        );
        expect(() =>
            createReleaseMetadata(
                'owner/repo',
                'echoes-of-mystra-tweeks-v1.2.3',
                '1.2.3',
            ),
        ).toThrow('must match');
    });

    it.each([
        '',
        'owner',
        'owner/repo/extra',
        'https://github.com/owner/repo',
        '../repo',
        'owner/..',
        'owner/repo?x=1',
        'owner/repo#asset',
    ])('rejects an invalid repository: %s', (repository) => {
        expect(() =>
            createReleaseMetadata(repository, 'v1.2.3', '1.2.3'),
        ).toThrow('owner/repository');
    });

    it.each([
        '',
        '1.2.3',
        'v1.2.4',
        'v1.2.3-beta.1',
        'unknown-v1.2.3',
        'ship-vehicle-sheet-v1.2.4',
        'ship-vehicle-sheet-latest',
    ])(
        'rejects a tag that does not exactly match the root version: %s',
        (tag) => {
            expect(() =>
                createReleaseMetadata('owner/repo', tag, '1.2.3'),
            ).toThrow('must match');
        },
    );

    it.each(['1.2.3-beta.1', '01.2.3', 'invalid'])(
        'rejects unsupported root versions: %s',
        (version) => {
            expect(() =>
                createReleaseMetadata('owner/repo', `v${version}`, version),
            ).toThrow('stable semver');
        },
    );
});
