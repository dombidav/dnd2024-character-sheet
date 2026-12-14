import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { state } from '../../../src/features/shared-vision/settings.ts';
import { registerVision } from '../../../src/features/shared-vision/vision.ts';

function tokenDocument(
    actorId = 'pc-a',
    level = 'ground',
    isHidden = false,
    role = 'inherit',
) {
    return {
        actorId,
        level,
        hidden: isHidden,
        sight: { enabled: true },
        includedInLevel: (current: { id: string }) => current.id === level,
        getFlag: () => role,
        getVisibilityTestPoints: () => [{ x: 10, y: 10 }],
        updateSource: vi.fn(),
    };
}

class NativeToken {
    constructor(public document = tokenDocument()) {}
    hasSight = true;
    isPreview = false;
    isFilteredOut = false;
    detectionFilter: unknown = null;
    // boolean-name-exempt: mocked native Token vision-source method.
    _isVisionSource(): boolean {
        return false;
    }
    // boolean-name-exempt: mocked native Token shared exploration method.
    _isFogExplorationSource(): boolean {
        return false;
    }
    // boolean-name-exempt: mocked native Token culling method.
    _testCulled(): boolean {
        return false;
    }
    get isVisible(): boolean {
        return true;
    }
    _onClickLeft(): void {}
}

class NativeSource {
    constructor(public object: NativeToken) {}
    get hasActiveLayer(): boolean {
        return true;
    }
}

class NativeVisibility {
    // boolean-name-exempt: native CanvasVisibility property.
    tokenVision = true;
    // boolean-name-exempt: native PIXI visibility property.
    visible = false;
    refresh(): void {}
    // boolean-name-exempt: mocked native CanvasVisibility method.
    testVisibility(): boolean {
        return true;
    }
    _createVisibilityTestConfig(): object {
        return {};
    }
}

class NativeScene {
    tokens = [
        tokenDocument(),
        tokenDocument('pc-b', 'upper'),
        tokenDocument('npc', 'secret'),
    ];
    levels = new Map([
        ['ground', { id: 'ground', index: 0 }],
        ['upper', { id: 'upper', index: 1 }],
        ['secret', { id: 'secret', index: 2 }],
    ]);
    get availableLevels(): Set<{ id: string; index: number }> {
        return new Set([this.levels.get('ground')!]);
    }
}

class NativeTokenDocument {
    light = { dim: 0, bright: 0 };
    actorId = 'pc-b';
    parent = { isView: true };
    sight = { enabled: true };
    getFlag(): string {
        return 'inherit';
    }
    // boolean-name-exempt: native CanvasDocument getter.
    get viewed(): boolean {
        return false;
    }
}

function install() {
    const config = {
        Note: {
            objectClass: class {
                get isVisible(): boolean {
                    return true;
                }
            },
        },
        Token: { objectClass: NativeToken, documentClass: NativeTokenDocument },
        Scene: { documentClass: NativeScene },
        Canvas: {
            visionSourceClass: NativeSource,
            groups: { visibility: { groupClass: NativeVisibility } },
            doorControlClass: class {
                get isVisible(): boolean {
                    return true;
                }
            },
            detectionModes: {},
        },
    };
    const user = { isGM: false };
    const hooks = new Map<string, (...args: unknown[]) => unknown>();
    vi.stubGlobal('game', { user });
    vi.stubGlobal('canvas', {
        level: { id: 'ground' },
        visibility: { tokenVision: true, testVisibility: () => false },
        effects: { visionSources: [], toggleMaskingFilters: vi.fn() },
    });
    vi.stubGlobal('CONFIG', config);
    vi.stubGlobal('CONST', { WALL_DOOR_TYPES: { SECRET: 2 } });
    vi.stubGlobal('foundry', {
        documents: { TokenDocument: NativeToken },
        canvas: { placeables: { Token: NativeToken } },
    });
    vi.stubGlobal('Hooks', {
        on: (name: string, handler: (...args: unknown[]) => unknown) =>
            hooks.set(name, handler),
    });
    registerVision();
    return { config, user, hooks };
}

describe('shared vision native integration', () => {
    beforeEach(() => {
        Object.assign(state, {
            isSharedVisionEnabled: true,
            isPreviewEnabled: true,
            isPreviewActive: false,
            pcActorIds: new Set(['pc-a', 'pc-b']),
        });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('retains the whole party across floors without depending on selection or Actor permission', () => {
        const { config } = install();
        const a = new config.Token.objectClass(tokenDocument());
        const b = new config.Token.objectClass(tokenDocument('pc-b', 'upper'));
        const npc = new config.Token.objectClass(tokenDocument('npc'));
        expect([
            a._isVisionSource(),
            b._isVisionSource(),
            npc._isVisionSource(),
        ]).toEqual([true, true, false]);
        expect(new config.Scene.documentClass().availableLevels).toEqual(
            new Set([
                { id: 'ground', index: 0 },
                { id: 'upper', index: 1 },
            ]),
        );
        // The second floor stays a source, but its flat polygon must not reveal the ground floor.
        const bSource = new config.Canvas.visionSourceClass(b);
        expect(bSource.hasActiveLayer).toBe(false);
        expect(b._isVisionSource()).toBe(true);
        expect(b.isVisible).toBe(false);
        // A canvas rebuild must instantiate the other deck's PC, otherwise its source disappears.
        const document = new config.Token.documentClass();
        expect(document.viewed).toBe(true);
        document.actorId = 'npc';
        expect(document.viewed).toBe(false);
        document.actorId = 'pc-b';
        document.parent.isView = false;
        expect(document.viewed).toBe(false);
    });

    it('excludes Hidden PCs and explicit NPC overrides while allowing explicit token PCs', () => {
        const { config } = install();
        expect(
            new config.Token.objectClass(
                tokenDocument('pc-a', 'ground', true),
            )._isVisionSource(),
        ).toBe(false);
        expect(
            new config.Token.objectClass(
                tokenDocument('pc-a', 'ground', false, 'npc'),
            )._isVisionSource(),
        ).toBe(false);
        expect(
            new config.Token.objectClass(
                tokenDocument('npc', 'upper', false, 'pc'),
            )._isVisionSource(),
        ).toBe(true);
    });

    it('keeps normal GM vision until explicitly previewing and never shows Hidden tokens in preview', () => {
        const { config, user } = install();
        user.isGM = true;
        const a = new config.Token.objectClass(tokenDocument());
        const b = new config.Token.objectClass(tokenDocument('pc-b', 'upper'));
        expect(a._isVisionSource()).toBe(false);
        state.isPreviewActive = true;
        expect([a._isVisionSource(), b._isVisionSource()]).toEqual([
            true,
            true,
        ]);
        expect(
            new config.Token.objectClass(tokenDocument('npc', 'ground', true))
                .isVisible,
        ).toBe(false);
        expect(
            new config.Token.objectClass(tokenDocument('npc')).isVisible,
        ).toBe(false);
        state.isPreviewActive = false;
        expect(a.isVisible).toBe(true);
    });

    it('blocks the native GM all-visible fallback for an empty party', () => {
        const { config, user } = install();
        user.isGM = true;
        state.isPreviewActive = true;
        const visibility = new config.Canvas.groups.visibility.groupClass();
        expect(visibility.testVisibility()).toBe(false);
        visibility.refresh();
        expect(visibility.visible).toBe(true);
    });

    it('restores native player source rules when Shared Vision is disabled', () => {
        const { config } = install();
        state.isSharedVisionEnabled = false;
        expect(
            new config.Token.objectClass(tokenDocument())._isVisionSource(),
        ).toBe(false);
        expect(
            new config.Canvas.groups.visibility.groupClass().testVisibility(),
        ).toBe(true);
    });
});
