import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import rootPackage from '../../package.json' with { type: 'json' };
import { getBuiltEntryPoint } from '../release/manifest.ts';
import { getModuleVersion, getReleaseModule } from '../release/modules.ts';

const [key, requestedVersion, ...extra] = process.argv.slice(2);
if (!key || extra.length) {
    throw new Error('Usage: npm run sqyre:prepare -- <module> [version]');
}

const target = getReleaseModule(key);
const version =
    requestedVersion ?? getModuleVersion(target, rootPackage.version);
if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error('Expected a stable version such as 0.0.11.');
}

const { id } = target.manifest;
const path = resolve('releases', `${id}-${version}.zip`);
const files = unzipSync(await readFile(path));
const manifest: unknown = JSON.parse(strFromU8(files['module.json']!));
const entry = getBuiltEntryPoint(manifest);
if (
    !entry ||
    !Object.hasOwn(files, entry) ||
    !manifest ||
    typeof manifest !== 'object' ||
    !('id' in manifest) ||
    manifest.id !== id ||
    !('version' in manifest) ||
    manifest.version !== version
) {
    throw new Error(`Invalid module archive: ${path}`);
}

console.log(path);
if (process.platform === 'win32') {
    execFileSync(
        'powershell.exe',
        [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            'Set-Clipboard -Value $env:SQYRE_ZIP_PATH -ErrorAction Stop',
        ],
        { env: { ...process.env, SQYRE_ZIP_PATH: path } },
    );
    console.log('ZIP path copied to clipboard.');
}
