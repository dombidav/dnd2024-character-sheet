import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerTokenizerFolders } from '../../../src/features/tokenizer-folders/folders.ts';

function install({
    isGM = false,
    isActive = true,
    version = '3.1.0',
    canBrowse = true,
} = {}) {
    const createDirectory = vi.fn<
        (
            source: string,
            target: string,
            options?: object,
        ) => Promise<{ target: string }>
    >(async (_source, target) => ({
        target,
    }));
    const browse = vi.fn<
        (
            source: string,
            target: string,
            options?: object,
        ) => Promise<{ target: string }>
    >(async (_source, target) => ({
        target,
    }));
    const picker = { createDirectory, browse };
    const settings = new Map<string, unknown>([
        ['pc-save-location', '[data] tokenizer/pc-images'],
        ['npc-save-location', '[data] tokenizer/npc-images'],
        ['wildcard-set-location', '[data] custom/sets'],
        ['paste-location', '[data] art/My%20Pictures/paste'],
        ['generated-frame-location', '[s3:bucket] cloud/frames'],
    ]);
    const can = vi.fn(() => canBrowse);
    vi.stubGlobal('game', {
        user: { isGM, can },
        modules: new Map([['tokenizer-2', { active: isActive, version }]]),
        settings: { get: (_id: string, key: string) => settings.get(key) },
    });
    vi.stubGlobal('foundry', {
        applications: { apps: { FilePicker: { implementation: picker } } },
    });
    registerTokenizerFolders();
    return { picker, createDirectory, browse, settings };
}

describe('Tokenizer folder verification on player clients', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('checks configured folders and parents without requesting player creation', async () => {
        const { picker, createDirectory, browse } = install();
        const options = { bucket: undefined };
        for (const target of [
            'tokenizer',
            'tokenizer/pc-images',
            'tokenizer/_masks',
            'tokenizer/_cache',
            'custom',
            'custom/sets',
            'custom/sets/pc',
            'custom/sets/npc',
            'art/My Pictures',
            'art/My Pictures/paste',
        ]) {
            expect(
                await picker.createDirectory('data', target, options),
            ).toEqual({ target });
            expect(browse).toHaveBeenLastCalledWith('data', target, options);
        }
        expect(createDirectory).not.toHaveBeenCalled();
    });

    it('preserves GM creation, unrelated folders and external storage', async () => {
        const { picker, createDirectory, browse } = install();
        for (const [source, target] of [
            ['data', 'tokenizer-unrelated'],
            ['data', 'tokenizer/other'],
            ['data', 'tokenizer/pc-images/new'],
            ['data', 'cloud/frames'],
            ['s3', 'tokenizer/pc-images'],
            ['public', 'tokenizer'],
        ]) {
            await picker.createDirectory(source!, target!);
            expect(createDirectory).toHaveBeenLastCalledWith(
                source,
                target,
                undefined,
            );
        }
        expect(browse).not.toHaveBeenCalled();
        const gm = install({ isGM: true });
        await gm.picker.createDirectory('data', 'tokenizer');
        expect(gm.createDirectory).toHaveBeenCalledOnce();
        expect(gm.browse).not.toHaveBeenCalled();
    });

    it('keeps missing-folder failures visible to callers and uses changed locations immediately', async () => {
        const { picker, browse, settings, createDirectory } = install();
        browse.mockRejectedValueOnce(new Error('Folder does not exist'));
        await expect(
            picker.createDirectory('data', 'tokenizer/pc-images'),
        ).rejects.toThrow('Folder does not exist');
        settings.set('pc-save-location', '[data] new/characters');
        await picker.createDirectory('data', 'new/characters');
        expect(browse).toHaveBeenLastCalledWith(
            'data',
            'new/characters',
            undefined,
        );
        await picker.createDirectory('data', 'tokenizer/pc-images');
        expect(createDirectory).toHaveBeenCalledOnce();
    });

    it('does not intercept invalid paths or unverified module versions', async () => {
        const { picker, settings, browse, createDirectory } = install();
        for (const location of [
            '[public] invalid/folder',
            '[data] bad/../folder',
            'bad/%zz',
            'bad//folder',
            'https://example.test/folder',
        ]) {
            settings.set('pc-save-location', location);
            await picker.createDirectory('data', 'invalid');
        }
        expect(browse).not.toHaveBeenCalled();
        expect(createDirectory).toHaveBeenCalledTimes(5);
        for (const options of [
            { isActive: false },
            { version: '3.2.0' },
            { canBrowse: false },
        ]) {
            const other = install(options);
            await other.picker.createDirectory('data', 'tokenizer');
            expect(other.createDirectory).toHaveBeenCalledOnce();
            expect(other.browse).not.toHaveBeenCalled();
        }
    });
});
