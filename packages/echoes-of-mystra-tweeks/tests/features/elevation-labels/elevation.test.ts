import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    registerElevationLabels,
    loadElevationSetting,
} from '../../../src/features/elevation-labels/elevation.ts';

class NativeToken {
    actor: { statuses: Set<string> } | null = { statuses: new Set() };
    renderFlags = { set: vi.fn() };
    getNativeText = vi.fn(() => '-40 ft');
    refreshNativeEffects = vi.fn();
    _getTooltipText(): string {
        return this.getNativeText();
    }
    _refreshEffects(): void {
        this.refreshNativeEffects();
    }
}

function install(isSavedEnabled = true) {
    const register = vi.fn<
        (
            scope: string,
            key: string,
            options: {
                default: unknown;
                scope: unknown;
                config: unknown;
                onChange: (value: unknown) => void;
            },
        ) => void
    >();
    const config = { Token: { objectClass: NativeToken } };
    const placed = new NativeToken();
    const preview = new NativeToken();
    const board = {
        ready: true,
        tokens: {
            placeables: [placed],
            preview: { children: [preview, {}] },
        },
    };
    vi.stubGlobal('game', {
        settings: { register, get: () => isSavedEnabled },
    });
    vi.stubGlobal('CONFIG', config);
    vi.stubGlobal('canvas', board);
    vi.stubGlobal('foundry', {
        canvas: { placeables: { Token: NativeToken } },
    });
    registerElevationLabels();
    loadElevationSetting();
    const onChange = register.mock.calls[0]![2].onChange;
    return { register, config, placed, preview, board, onChange };
}

describe('conditional token elevation', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('registers a default-on world setting and hides labels without a qualifying active status', () => {
        const { register, config } = install();
        expect(register).toHaveBeenCalledWith(
            'echoes-of-mystra-tweeks',
            'isConditionalElevationEnabled',
            expect.objectContaining({
                default: true,
                scope: 'world',
                config: true,
            }),
        );
        const token = new config.Token.objectClass();
        expect(token._getTooltipText()).toBe('');
        token.actor!.statuses.add('hovering');
        token.actor!.statuses.add('prone');
        expect(token._getTooltipText()).toBe('');
        token.actor = null;
        expect(token._getTooltipText()).toBe('');
        expect(token.getNativeText).not.toHaveBeenCalled();
    });

    it.each(['flying', 'burrowing', 'falling'])(
        'preserves native formatting with %s and refreshes on status gain/loss',
        (status) => {
            const { config } = install();
            const token = new config.Token.objectClass();
            expect(token._getTooltipText()).toBe('');
            token.actor!.statuses.add(status);
            token._refreshEffects();
            expect(token.renderFlags.set).toHaveBeenCalledExactlyOnceWith({
                refreshTooltip: true,
            });
            expect(token._getTooltipText()).toBe('-40 ft');
            token.renderFlags.set.mockClear();
            token.actor!.statuses.add('poisoned');
            token._refreshEffects();
            expect(token.renderFlags.set).not.toHaveBeenCalled();
            token.actor!.statuses.delete(status);
            token._refreshEffects();
            expect(token.renderFlags.set).toHaveBeenCalledExactlyOnceWith({
                refreshTooltip: true,
            });
            expect(token._getTooltipText()).toBe('');
            expect(token.refreshNativeEffects).toHaveBeenCalledTimes(3);
        },
    );

    it('keeps the label with another qualifying status and preserves the native zero-height empty label', () => {
        const { config } = install();
        const token = new config.Token.objectClass();
        token.actor!.statuses = new Set(['flying', 'falling']);
        expect(token._getTooltipText()).toBe('-40 ft');
        token.actor!.statuses.delete('flying');
        token._refreshEffects();
        expect(token.renderFlags.set).not.toHaveBeenCalled();
        token.getNativeText.mockReturnValue('');
        expect(token._getTooltipText()).toBe('');
    });

    it('loads disabled settings and refreshes placed and preview labels only when the setting changes', () => {
        const { config, placed, preview, board, onChange } = install(false);
        const token = new config.Token.objectClass();
        expect(token._getTooltipText()).toBe('-40 ft');
        expect(placed.renderFlags.set).toHaveBeenCalledOnce();
        expect(preview.renderFlags.set).toHaveBeenCalledOnce();
        onChange(false);
        expect(placed.renderFlags.set).toHaveBeenCalledOnce();
        onChange(true);
        expect(token._getTooltipText()).toBe('');
        expect(placed.renderFlags.set).toHaveBeenCalledTimes(2);
        expect(preview.renderFlags.set).toHaveBeenCalledTimes(2);
        board.ready = false;
        onChange(false);
        expect(token._getTooltipText()).toBe('-40 ft');
        expect(placed.renderFlags.set).toHaveBeenCalledTimes(2);
        vi.stubGlobal('canvas', {
            ready: true,
            tokens: { placeables: [placed], preview: null },
        });
        onChange(true);
        expect(placed.renderFlags.set).toHaveBeenCalledTimes(3);
    });
});
