import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerExploration } from '../../../src/features/exploration/exploration.ts';
import { state } from '../../../src/features/shared-vision/settings.ts';

function fogDocument(isGM: boolean, level = 'ground') {
    const texture = { baseTexture: { valid: true }, destroy: vi.fn() };
    return {
        user: { isGM },
        level,
        explored: 'actual-history',
        getTexture: () => texture,
    };
}

const nativeCommit = vi.fn();
class NativeFog {
    textureConfiguration = { width: 100, height: 100 };
    commit(): void {
        nativeCommit();
    }
    async _unionizeSharedExploration(
        _fogs: ReturnType<typeof fogDocument>[],
    ): Promise<unknown> {
        void _fogs;
        return 'native';
    }
}
class NativeFilter {
    uniforms: Record<string, unknown> = {};
    static _createFragmentShader(): string {
        return 'void main() { vec4 fow = mix(unexplored, explored, max(r,v)); }';
    }
    apply(): void {}
}

function install() {
    const render = vi.fn();
    const output = { destroy: vi.fn() };
    const config = {
        AmbientLight: { documentClass: class {} },
        Canvas: {
            fogManager: NativeFog,
            visibilityFilter: NativeFilter,
            lightSourceClass: class {},
            darknessSourceClass: class {},
        },
    };
    vi.stubGlobal('Hooks', { on: vi.fn() });
    vi.stubGlobal('game', { user: { isGM: true } });
    vi.stubGlobal('CONFIG', config);
    vi.stubGlobal('canvas', {
        level: { id: 'ground' },
        app: { renderer: { render } },
        scene: { getFlag: () => true },
    });
    vi.stubGlobal('PIXI', {
        BLEND_MODES: { MAX_COLOR: 40 },
        Sprite: class {
            destroy(): void {}
        },
    });
    vi.stubGlobal('foundry', {
        canvas: { Canvas: { getRenderTexture: () => output } },
    });
    registerExploration();
    return { config, render, output };
}

describe('exploration and GM isolation', () => {
    beforeEach(() => {
        nativeCommit.mockReset();
        Object.assign(state, {
            isPreviewActive: false,
            isPreviewLoading: false,
            isExplorationEnabled: true,
        });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('never commits actual exploration while opening, viewing or closing the GM preview', () => {
        const { config } = install();
        const fog = new config.Canvas.fogManager();
        fog.commit();
        expect(nativeCommit).toHaveBeenCalledTimes(1);
        state.isPreviewLoading = true;
        fog.commit();
        state.isPreviewLoading = false;
        state.isPreviewActive = true;
        fog.commit();
        expect(nativeCommit).toHaveBeenCalledTimes(1);
    });

    it('unions player history only on the correct level, excluding private GM knowledge', async () => {
        const { config, render } = install();
        state.isPreviewActive = true;
        const histories = [
            fogDocument(false),
            fogDocument(true),
            fogDocument(false, 'upper'),
        ];
        const before = histories.map((fog) => fog.explored);
        const result =
            await new config.Canvas.fogManager()._unionizeSharedExploration(
                histories,
            );
        expect(render).toHaveBeenCalledTimes(1);
        expect(result).toHaveProperty('updateData', null);
        expect(histories.map((fog) => fog.explored)).toEqual(before);
        expect(histories[0]!.getTexture().destroy).toHaveBeenCalledOnce();
    });

    it('keeps artificial exploration confined to shader uniforms, leaving native history recording active', () => {
        const { config } = install();
        const filter = new config.Canvas.visibilityFilter();
        state.isPreviewActive = true;
        filter.apply();
        expect(filter.uniforms.eomExploredRegion).toBe(true);
        state.isExplorationEnabled = false;
        filter.apply();
        expect(filter.uniforms.eomExploredRegion).toBe(false);
        state.isPreviewActive = false;
        new config.Canvas.fogManager().commit();
        expect(nativeCommit).toHaveBeenCalledOnce();
    });
});
