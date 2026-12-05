import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import rootPackage from '../../package.json' with { type: 'json' };
import { createManifest } from '../release/manifest.ts';
import { getModuleVersion, getReleaseModule } from '../release/modules.ts';

/** Share build settings while giving each module isolated inputs, assets, and output. */
export function createModuleBuild(key: string) {
    const target = getReleaseModule(key);
    const root = fileURLToPath(
        new URL(`../../packages/${key}/`, import.meta.url),
    );
    return defineConfig({
        root,
        publicDir: 'static',
        plugins: [
            {
                name: 'module-manifest',
                generateBundle(_, bundle) {
                    const entry = Object.values(bundle).find(
                        (output) => output.type === 'chunk' && output.isEntry,
                    );
                    if (!entry)
                        this.error('Missing the Foundry module entry point.');
                    const manifest = createManifest(
                        getModuleVersion(target, rootPackage.version),
                        {
                            manifest: process.env.FOUNDRY_MANIFEST_URL,
                            download: process.env.FOUNDRY_DOWNLOAD_URL,
                        },
                        target,
                    );
                    manifest.esmodules = [entry.fileName];
                    this.emitFile({
                        type: 'asset',
                        fileName: 'module.json',
                        source: `${JSON.stringify(manifest, null, 2)}\n`,
                    });
                },
            },
        ],
        build: {
            outDir: `../../dist/${key}`,
            emptyOutDir: true,
            target: 'es2023',
            sourcemap: false,
            minify: true,
            modulePreload: false,
            rolldownOptions: {
                input: `${root}src/main.ts`,
                output: {
                    format: 'es',
                    entryFileNames: 'scripts/main-[hash].js',
                    chunkFileNames: 'scripts/[name]-[hash].js',
                },
            },
        },
    });
}
