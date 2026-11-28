import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MODULE_ID } from '../src/module-id.ts';
import { onInit, onSetup } from '../src/lifecycle.ts';
import { verbose } from '../src/settings.ts';

const { registerPaperSheet } = vi.hoisted(() => ({
    registerPaperSheet: vi.fn(),
}));
vi.mock('../src/features/paper-sheet/paper-sheet.ts', () => ({
    registerPaperSheet,
}));

describe('module lifecycle', () => {
    const register = vi.fn();
    const get = vi.fn<(namespace: string, key: string) => unknown>(() => true);

    beforeEach(() => {
        vi.stubGlobal('game', {
            system: { id: 'dnd5e' },
            settings: { register, get },
        });
    });

    it('registers its settings and sheet during init and loads the saved verbose setting during setup', () => {
        expect(register).not.toHaveBeenCalled();
        expect(registerPaperSheet).not.toHaveBeenCalled();
        onInit();
        expect(registerPaperSheet).toHaveBeenCalledOnce();
        expect(register).toHaveBeenCalledWith(
            MODULE_ID,
            'theme',
            expect.objectContaining({
                scope: 'client',
                default: 'paper',
                choices: { paper: 'Parchment', dark: 'Dark' },
            }),
        );
        expect(get).not.toHaveBeenCalled();
        onSetup();
        expect(get).toHaveBeenCalledExactlyOnceWith(MODULE_ID, 'isVerbose');
        expect(verbose.isVerbose).toBe(true);
    });

    it('does not initialize outside a D&D 5e world', () => {
        vi.stubGlobal('game', {
            system: { id: 'pf2e' },
            settings: { register, get },
        });
        onInit();
        onSetup();
        expect(register).not.toHaveBeenCalled();
        expect(registerPaperSheet).not.toHaveBeenCalled();
        expect(get).not.toHaveBeenCalled();
    });
});
