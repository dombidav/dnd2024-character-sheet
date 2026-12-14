import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackgroundExploration } from '../../../src/features/exploration/background.ts';
import { state } from '../../../src/features/shared-vision/settings.ts';

class Texture {
    points = new Set<string>();
    baseTexture = { valid: true };
    destroy = vi.fn();
}
class Container {
    children: Container[] = [];
    points = new Set<string>();
    mask: Container | null = null;
    addChild<T extends Container>(child: T): T {
        this.children.push(child);
        return child;
    }
    destroy = vi.fn();
    removeChildren(): Container[] {
        return this.children.splice(0);
    }
    collect(): Set<string> {
        const points = new Set(this.points);
        for (const child of this.children) {
            if (child === this.mask) continue;
            for (const point of child.collect()) points.add(point);
        }
        return this.mask
            ? new Set(
                  [...points].filter((point) => this.mask!.points.has(point)),
              )
            : points;
    }
}
class Graphics extends Container {
    blendMode = 0;
    clear(): this {
        this.points.clear();
        return this;
    }
    beginFill(): this {
        return this;
    }
    endFill(): this {
        return this;
    }
    drawShape(shape: string[]): this {
        for (const point of shape) this.points.add(point);
        return this;
    }
}
class Sprite extends Container {
    constructor(public texture = new Texture()) {
        super();
    }
    width = 0;
    height = 0;
    blendMode = 0;
    override collect(): Set<string> {
        return this.texture.points;
    }
}
class Token {
    hasSight = true;
    isPreview = false;
    document = {
        level: 'lower',
        actorId: null,
        hidden: false,
        getFlag: () => 'pc',
    };
}

function source(level = 'lower', point = 'A') {
    const object = new Token();
    object.document.level = level;
    return {
        object,
        active: true,
        isBlinded: false,
        isPreview: false,
        sourceId: level,
        updateId: 1,
        shape: [point],
        light: ['lit', 'unlit'],
        radius: 15,
        lightRadius: 0,
    };
}

function history(
    points: string[],
    userId = 'player',
    level = 'lower',
    isGM = false,
) {
    const texture = new Texture();
    texture.points = new Set(points);
    return {
        id: `${userId}-${level}`,
        user: { id: userId, isGM },
        level,
        explored: 'prior',
        timestamp: 0,
        getTexture: () => texture,
        update: vi.fn(async () => undefined),
    };
}

function install() {
    const collection = new Map<string, ReturnType<typeof history>>();
    const nativeSource = source();
    const render = vi.fn(
        (
            object: Container,
            options: {
                renderTexture: Texture;
                // boolean-name-exempt: native PIXI renderer option.
                clear?: boolean;
            },
        ) => {
            if (options.clear) options.renderTexture.points.clear();
            for (const point of object.collect())
                options.renderTexture.points.add(point);
        },
    );
    const extract = vi.fn(async ({ texture }: { texture: Texture }) =>
        [...texture.points].sort().join(','),
    );
    const destroyExtractor = vi.fn();
    const documents: ReturnType<typeof history>[] = [];
    const get = vi.fn(async () => documents);
    const create = vi.fn(async (data: object, operation: object) => {
        void data;
        void operation;
        return undefined;
    });
    const scene = {
        id: 'scene',
        tokenVision: true,
        fog: { mode: 2 },
        levels: new Map([['lower', { elevation: { base: 40 } }]]),
        regions: [],
    };
    const canvasState = {
        ready: true,
        scene,
        level: { id: 'upper' },
        dimensions: { sceneX: 120, sceneY: 80 },
        app: { renderer: { render } },
        visibility: { textureConfiguration: { width: 100, height: 100 } },
        effects: {
            visionSources: [nativeSource],
            lightSources: [] as ReturnType<typeof light>[],
            darknessSources: [],
        },
        environment: {
            darknessLevel: 0,
            globalLightSource: {
                active: false,
                updateId: 0,
                data: { darkness: { min: 0, max: 1 } },
                shape: ['lit', 'unlit'],
            },
        },
    };
    vi.stubGlobal('canvas', canvasState);
    vi.stubGlobal('game', {
        user: { id: 'player', isGM: false },
        collections: new Map([['FogExploration', collection]]),
    });
    vi.stubGlobal('CONST', { FOG_EXPLORATION_MODES: { SHARED: 2 } });
    vi.stubGlobal('PIXI', {
        Container,
        LegacyGraphics: Graphics,
        Sprite,
        BLEND_MODES: { MAX_COLOR: 40 },
        Matrix: class {
            translate = vi.fn();
        },
    });
    vi.stubGlobal('foundry', {
        documents: { FogExploration: { database: { get }, create } },
        canvas: {
            placeables: { Token },
            Canvas: { getRenderTexture: () => new Texture() },
            TextureExtractor: class {
                extract = extract;
                destroy = destroyExtractor;
            },
        },
    });
    return {
        collection,
        nativeSource,
        canvasState,
        render,
        extract,
        destroyExtractor,
        documents,
        get,
        create,
    };
}

function light(level = 'lower') {
    return {
        sourceId: 'torch',
        updateId: 0,
        active: true,
        isPreview: false,
        shape: ['lit'],
        object: { document: { includedInLevel: (id: string) => id === level } },
    };
}

describe('background deck exploration', () => {
    it('records a recreated native source even when its native update counter restarts', async () => {
        const { canvasState, create } = install();
        const recorder = new BackgroundExploration();
        recorder.capture();
        canvasState.effects.visionSources = [source('lower', 'B')];
        recorder.capture();
        await recorder.clear();
        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({ explored: 'A,B' }),
            expect.anything(),
        );
    });
    beforeEach(() => {
        vi.useFakeTimers();
        Object.assign(state, {
            isSharedVisionEnabled: true,
            isPreviewActive: false,
            isPreviewLoading: false,
        });
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('captures every position before asynchronous persistence, without changing the displayed level', async () => {
        const { nativeSource, canvasState, create } = install();
        const recorder = new BackgroundExploration();
        recorder.capture();
        nativeSource.shape = ['B'];
        nativeSource.updateId++;
        recorder.capture();
        nativeSource.shape = ['C'];
        nativeSource.updateId++;
        recorder.capture();
        await recorder.clear();
        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({
                level: 'lower',
                explored: 'A,B,C',
                user: 'player',
            }),
            expect.objectContaining({ share: true, loadFog: false }),
        );
        expect(canvasState.level.id).toBe('upper');
        expect(canvasState.scene).not.toHaveProperty('_view');
    });

    it('preserves older player history and excludes private GM history and other decks', async () => {
        const { documents, get, create, collection } = install();
        const own = history(['old']);
        own.update.mockImplementation(async () => {
            if (collection.get(own.id) !== own)
                throw new Error('Native backend requires a cached document');
        });
        documents.push(
            own,
            history(['party'], 'other'),
            history(['secret'], 'gm', 'lower', true),
            history(['wrong'], 'other', 'upper'),
        );
        const recorder = new BackgroundExploration();
        recorder.capture();
        await recorder.clear();
        expect(own.update).toHaveBeenCalledWith(
            expect.objectContaining({ explored: 'A,old,party' }),
            expect.objectContaining({ share: true }),
        );
        expect(get).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                query: { scene: 'scene', level: 'lower', user: 'player' },
                queryOptions: {
                    sharedFog: true,
                    latencyMS: Number.MAX_SAFE_INTEGER,
                },
            }),
        );
        expect(create).not.toHaveBeenCalled();
    });

    it('keeps histories isolated and avoids rendering or saving unchanged sources', async () => {
        const { canvasState, render, create } = install();
        canvasState.effects.visionSources.push(source('hold', 'H'));
        const recorder = new BackgroundExploration();
        recorder.capture();
        recorder.capture();
        expect(render).toHaveBeenCalledTimes(4);
        await recorder.flush();
        await recorder.flush();
        expect(create).toHaveBeenCalledTimes(2);
        expect(create.mock.calls.map((call) => call[0])).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ level: 'lower', explored: 'A' }),
                expect.objectContaining({ level: 'hold', explored: 'H' }),
            ]),
        );
        await recorder.clear();
    });

    it('intersects native light perception with illumination on the same level', async () => {
        const { nativeSource, canvasState, create } = install();
        nativeSource.radius = 0;
        nativeSource.lightRadius = 100;
        canvasState.effects.lightSources.push(light(), light('upper'));
        const recorder = new BackgroundExploration();
        recorder.capture();
        await recorder.clear();
        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({ explored: 'lit' }),
            expect.anything(),
        );
    });

    it.each(['isPreviewActive', 'isPreviewLoading'] as const)(
        'never records %s',
        async (key) => {
            const { create, render } = install();
            state[key] = true;
            const recorder = new BackgroundExploration();
            recorder.capture();
            await recorder.clear();
            expect(create).not.toHaveBeenCalled();
            expect(render).not.toHaveBeenCalled();
        },
    );

    it('does not record GM view, hidden sources, blindness, viewed levels or disabled shared vision', async () => {
        const { nativeSource, create } = install();
        const recorder = new BackgroundExploration();
        nativeSource.isBlinded = true;
        recorder.capture();
        nativeSource.isBlinded = false;
        nativeSource.object.document.hidden = true;
        recorder.capture();
        nativeSource.object.document.hidden = false;
        nativeSource.object.document.level = 'upper';
        recorder.capture();
        nativeSource.object.document.level = 'lower';
        state.isSharedVisionEnabled = false;
        recorder.capture();
        state.isSharedVisionEnabled = true;
        vi.stubGlobal('game', { user: { id: 'gm', isGM: true } });
        recorder.capture();
        await recorder.clear();
        expect(create).not.toHaveBeenCalled();
    });

    it('cancels a pending observation after a fog reset and releases its resources', async () => {
        const { create, destroyExtractor } = install();
        const recorder = new BackgroundExploration();
        recorder.capture();
        recorder.discard();
        await recorder.flush();
        expect(create).not.toHaveBeenCalled();
        expect(destroyExtractor).toHaveBeenCalledOnce();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('does not resurrect exploration if reset occurs during a database read', async () => {
        const { get, create } = install();
        let resolveRead:
            ((documents: ReturnType<typeof history>[]) => void) | undefined;
        get.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolveRead = resolve;
                }),
        );
        const recorder = new BackgroundExploration();
        recorder.capture();
        const pending = recorder.flush();
        await vi.advanceTimersByTimeAsync(0);
        recorder.discard();
        resolveRead!([]);
        await pending;
        expect(create).not.toHaveBeenCalled();
    });

    it('retains observations captured while an older texture is being extracted', async () => {
        const { extract, create, nativeSource } = install();
        let resolveExtraction: ((value: string) => void) | undefined;
        extract.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolveExtraction = resolve;
                }),
        );
        const recorder = new BackgroundExploration();
        recorder.capture();
        const pending = recorder.flush();
        await vi.advanceTimersByTimeAsync(0);
        nativeSource.shape = ['B'];
        nativeSource.updateId++;
        recorder.capture();
        resolveExtraction!('A');
        await pending;
        await recorder.clear();
        expect(create).toHaveBeenLastCalledWith(
            expect.objectContaining({ explored: 'A,B' }),
            expect.anything(),
        );
    });

    it('records native global illumination through the PC light-perception mask', async () => {
        const { nativeSource, canvasState, create } = install();
        nativeSource.radius = 0;
        nativeSource.lightRadius = 100;
        canvasState.environment.globalLightSource.active = true;
        const recorder = new BackgroundExploration();
        recorder.capture();
        await recorder.clear();
        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({ explored: 'lit,unlit' }),
            expect.anything(),
        );
    });
});
