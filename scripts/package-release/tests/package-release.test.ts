import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync, strFromU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { releaseModules } from '../../release/modules.ts';
import { run } from '../../release/process.ts';

const repository = fileURLToPath(new URL('../../../', import.meta.url));
const fixtures = resolve(repository, '.tmp');

describe('selected-module local packaging in isolated fixtures', () => {
    let root: string;

    beforeEach(async () => {
        // Keep fixtures below the repo so the installed tsx/fflate can resolve without new installs.
        await mkdir(fixtures, { recursive: true });
        root = await mkdtemp(join(fixtures, 'module-package-'));
        for (const script of ['package-release', 'release']) {
            await cp(
                resolve(repository, 'scripts', script),
                join(root, 'scripts', script),
                { recursive: true },
            );
        }
        const scripts: Record<string, string> = {};
        for (const target of releaseModules) {
            const directory = join(root, 'packages', target.key, 'static');
            await mkdir(directory, { recursive: true });
            await writeFile(
                join(directory, 'module.json'),
                JSON.stringify({
                    ...target.manifest,
                    ...(target.hasIndependentVersion
                        ? { version: '0.0.0' }
                        : {}),
                }),
            );
            scripts[`build:${target.key}`] =
                `node fixture-build.mjs ${target.key}`;
        }
        const metadata = {
            name: 'module-package-fixture',
            version: '1.2.3',
            private: true,
            type: 'module',
            scripts,
        };
        await writeFile(join(root, 'package.json'), JSON.stringify(metadata));
        await writeFile(
            join(root, 'package-lock.json'),
            JSON.stringify({
                name: metadata.name,
                version: metadata.version,
                lockfileVersion: 3,
                packages: { '': metadata },
            }),
        );
        await writeFile(
            join(root, 'fixture-build.mjs'),
            `
            import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
            const key = process.argv[2];
            const manifest = JSON.parse(readFileSync('packages/' + key + '/static/module.json', 'utf8'));
            if (key === 'paper-character-sheet') {
                manifest.version = JSON.parse(readFileSync('package.json', 'utf8')).version;
            }
            mkdirSync('dist/' + key + '/scripts', { recursive: true });
            writeFileSync('dist/' + key + '/module.json', JSON.stringify(manifest));
            writeFileSync('dist/' + key + '/scripts/main.js', 'export {};');
        `,
        );
    });

    afterEach(async () => {
        if (
            dirname(resolve(root)) !== fixtures ||
            !root.startsWith(join(fixtures, 'module-package-'))
        ) {
            throw new Error('Refusing to remove an unexpected fixture path.');
        }
        await rm(root, { recursive: true, force: true });
    });

    function packageModule(key: string, increment = 'patch') {
        return run(
            process.execPath,
            [
                '--import',
                'tsx',
                join(root, 'scripts/package-release/package-release.ts'),
                increment,
                key,
            ],
            root,
            true,
        );
    }

    it.each(['paper-character-sheet'])(
        'bumps root metadata and archives only %s, preserving existing outputs and ZIPs',
        async (key) => {
            await mkdir(join(root, 'dist/ship-vehicle-sheet'), {
                recursive: true,
            });
            await writeFile(
                join(root, 'dist/ship-vehicle-sheet/marker'),
                'keep',
            );
            await mkdir(join(root, 'releases'));
            await writeFile(
                join(root, 'releases/previous.zip'),
                'keep previous',
            );
            packageModule(key);
            const files = unzipSync(
                await readFile(join(root, 'releases', `${key}-1.2.4.zip`)),
            );
            expect(JSON.parse(strFromU8(files['module.json']!))).toMatchObject({
                id: key,
                version: '1.2.4',
            });
            expect(Object.keys(files).sort()).toEqual([
                'module.json',
                'scripts/main.js',
            ]);
            expect(
                JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
                    .version,
            ).toBe('1.2.4');
            expect(
                JSON.parse(
                    await readFile(join(root, 'package-lock.json'), 'utf8'),
                ).packages[''].version,
            ).toBe('1.2.4');
            expect(
                await readFile(
                    join(root, 'dist/ship-vehicle-sheet/marker'),
                    'utf8',
                ),
            ).toBe('keep');
            expect(
                await readFile(join(root, 'releases/previous.zip'), 'utf8'),
            ).toBe('keep previous');
        },
        30_000,
    );

    it.each(['ship-vehicle-sheet', 'echoes-of-mystra-tweeks', 'foundry-mcp'])(
        'packages %s at 0.0.1 and then 0.0.2 with root metadata intact',
        async (key) => {
            const rootVersion = await readFile(join(root, 'package.json'));
            const rootLock = await readFile(join(root, 'package-lock.json'));
            packageModule(key);
            const firstPath = join(root, 'releases', `${key}-0.0.1.zip`);
            const first = await readFile(firstPath);
            packageModule(key);
            const next = unzipSync(
                await readFile(join(root, 'releases', `${key}-0.0.2.zip`)),
            );
            expect(JSON.parse(strFromU8(next['module.json']!))).toMatchObject({
                id: key,
                version: '0.0.2',
                ...(key === 'ship-vehicle-sheet'
                    ? { documentTypes: { Actor: { ship: {} } } }
                    : {}),
            });
            expect(await readFile(firstPath)).toEqual(first);
            expect(await readFile(join(root, 'package.json'))).toEqual(
                rootVersion,
            );
            expect(await readFile(join(root, 'package-lock.json'))).toEqual(
                rootLock,
            );
        },
        30_000,
    );

    it('rejects a Ship minor package before changing its manifest', async () => {
        const path = join(
            root,
            'packages/ship-vehicle-sheet/static/module.json',
        );
        const before = await readFile(path);
        expect(() => packageModule('ship-vehicle-sheet', 'minor')).toThrow(
            'only patch',
        );
        expect(await readFile(path)).toEqual(before);
    });

    it('rejects unknown modules before version changes', async () => {
        const original = await readFile(join(root, 'package.json'), 'utf8');
        expect(() => packageModule('unknown')).toThrow('Unknown module');
        expect(await readFile(join(root, 'package.json'), 'utf8')).toBe(
            original,
        );
    }, 30_000);

    it('restores the Ship manifest when its build fails', async () => {
        const files = [
            'package.json',
            'package-lock.json',
            'packages/ship-vehicle-sheet/static/module.json',
        ];
        const originals = await Promise.all(
            files.map((file) => readFile(join(root, file), 'utf8')),
        );
        await writeFile(join(root, 'fixture-build.mjs'), 'process.exit(1);');
        expect(() => packageModule('ship-vehicle-sheet')).toThrow();
        expect(
            await Promise.all(
                files.map((file) => readFile(join(root, file), 'utf8')),
            ),
        ).toEqual(originals);
    }, 30_000);
});
