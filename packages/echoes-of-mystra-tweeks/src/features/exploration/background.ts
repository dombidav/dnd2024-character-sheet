import { MODULE_ID } from '../../module-id.ts';
import { state } from '../shared-vision/settings.ts';
import { isSharedSource } from '../shared-vision/vision.ts';
import {
    type SceneV14,
    type FoundryBlendModes,
    type PCVisionSource,
} from '../shared-vision/vision.types.js';
import {
    type BackgroundContext,
    type BackgroundFogClass,
    type BackgroundLevel,
    type BackgroundFrame,
    type TextureExtractorV14,
} from './background.types.js';
import { drawGlobalIllumination } from './illumination.ts';

/** Records native PC sight on decks which the local player is not displaying. */
export class BackgroundExploration {
    private readonly levels = new Map<string, BackgroundLevel>();
    private context: BackgroundContext | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private queue = Promise.resolve();
    private generation = 0;
    private signature = '';
    private environmentRevision = 0;
    private readonly sourceEpochs = new WeakMap<object, number>();
    private nextSourceEpoch = 0;

    private getSourceStamp(source: { updateId: number }): string {
        let epoch = this.sourceEpochs.get(source);
        if (epoch === undefined) {
            epoch = ++this.nextSourceEpoch;
            this.sourceEpochs.set(source, epoch);
        }
        // Native sources restart updateId after destruction (for example sight off/on).
        return `${epoch}:${source.updateId}`;
    }

    invalidate(): void {
        this.signature = '';
        this.environmentRevision++;
    }

    capture(): void {
        if (
            !canvas?.ready ||
            game.user.isGM ||
            !state.isSharedVisionEnabled ||
            state.isPreviewActive ||
            state.isPreviewLoading ||
            !canvas.scene?.tokenVision ||
            (canvas.scene as unknown as SceneV14).fog.mode !==
                CONST.FOG_EXPLORATION_MODES.SHARED
        )
            return;
        const sources = [...canvas.effects.visionSources].filter(
            (source): source is PCVisionSource =>
                source.object instanceof foundry.canvas.placeables.Token &&
                source.object.document.level !== canvas!.level?.id &&
                isSharedSource(source.object) &&
                source.active &&
                !source.isBlinded &&
                !source.isPreview,
        );
        if (!sources.length) {
            this.signature = '';
            return;
        }
        // visibilityRefresh also fires on selection. Geometry IDs avoid GPU work and writes then.
        const lightingSignature = [
            this.environmentRevision,
            ...[
                ...canvas.effects.lightSources,
                ...canvas.effects.darknessSources,
            ].flatMap((source) => [
                source.sourceId,
                this.getSourceStamp(source),
            ]),
            canvas.environment.darknessLevel,
            canvas.environment.globalLightSource.updateId,
        ].join('|');
        const signature = [
            canvas.level?.id,
            lightingSignature,
            ...sources.flatMap((source) => [
                source.sourceId,
                this.getSourceStamp(source),
            ]),
        ].join('|');
        if (signature === this.signature) return;
        this.signature = signature;
        if (!this.context) {
            const observation = foundry.canvas.Canvas.getRenderTexture({
                textureConfiguration: canvas.visibility.textureConfiguration,
            });
            const sprite = new PIXI.Sprite(observation);
            sprite.blendMode = (
                PIXI.BLEND_MODES as unknown as FoundryBlendModes
            ).MAX_COLOR;
            this.context = {
                observation,
                sprite,
                sceneId: canvas.scene.id!,
                userId: game.user.id!,
                configuration: { ...canvas.visibility.textureConfiguration },
                renderer: canvas.app.renderer as PIXI.Renderer,
                // Separate extractor hashes: one deck must never suppress another deck's save.
                extractor: new foundry.canvas.TextureExtractor(
                    canvas.app.renderer as PIXI.Renderer,
                    {
                        callerName: `${MODULE_ID}:background`,
                        controlHash: false,
                        format: canvas.visibility.textureConfiguration.format,
                    },
                ) as TextureExtractorV14,
            };
        }
        const context = this.context;
        const byLevel = new Map<string, typeof sources>();
        for (const source of sources) {
            const level = source.object.document.level;
            const group = byLevel.get(level);
            if (group) group.push(source);
            else byLevel.set(level, [source]);
        }
        const transform = new PIXI.Matrix();
        transform.translate(
            -canvas.dimensions.sceneX,
            -canvas.dimensions.sceneY,
        );
        for (const [levelId, visionSources] of byLevel) {
            const levelSignature = [
                lightingSignature,
                ...visionSources.flatMap((source) => [
                    source.sourceId,
                    this.getSourceStamp(source),
                ]),
            ].join('|');
            let level = this.levels.get(levelId);
            if (level?.signature === levelSignature) continue;
            if (!level) {
                level = {
                    signature: '',
                    frame: createFrame(),
                    texture: foundry.canvas.Canvas.getRenderTexture({
                        clearColor: [0, 0, 0, 1],
                        textureConfiguration: context.configuration,
                    }),
                    revision: 0,
                    savedRevision: 0,
                };
                this.levels.set(levelId, level);
            }
            const { container, global, illumination, mask, sight } =
                level.frame;
            if (level.frame.lightingSignature !== lightingSignature) {
                for (const child of global.removeChildren())
                    child.destroy({ children: true });
                drawGlobalIllumination(levelId, global);
                level.frame.lightingSignature = lightingSignature;
            }
            illumination.clear().beginFill(0xff0000);
            for (const source of canvas.effects.lightSources) {
                if (
                    !source.active ||
                    source.isPreview ||
                    !source.object?.document.includedInLevel(levelId)
                )
                    continue;
                illumination.drawShape(source.shape);
            }
            illumination.endFill();
            mask.clear().beginFill(0xff0000);
            sight.clear().beginFill(0xff0000);
            for (const source of visionSources) {
                if (source.radius > 0) sight.drawShape(source.shape);
                if (source.lightRadius > 0) mask.drawShape(source.light);
            }
            sight.endFill();
            mask.endFill();
            // Native darkness sources constrain vision geometry through their level's edges.
            // Do not add surfaceExposure: native FogManager deliberately excludes those surfaces.
            // Isolate ERASE operations inside the observation. They must never erase old history.
            // Reuse a single scratch texture across decks and animation frames.
            context.renderer.render(container, {
                renderTexture: context.observation,
                clear: true,
                transform,
            });
            context.renderer.render(context.sprite, {
                renderTexture: level.texture,
                clear: false,
            });
            level.revision++;
            level.signature = levelSignature;
        }
        // Coalesce extraction/database writes, never observations: the GPU snapshot above is synchronous.
        if (!this.timer)
            this.timer = setTimeout(() => {
                this.timer = null;
                void this.flush().catch(reportBackgroundError);
            }, 2000);
    }

    flush(): Promise<void> {
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        const generation = this.generation;
        this.queue = this.queue.catch(reportBackgroundError).then(async () => {
            if (generation !== this.generation || !this.context) return;
            for (const [levelId, level] of this.levels) {
                if (level.savedRevision === level.revision) continue;
                await this.saveLevel(levelId, level, generation);
            }
        });
        return this.queue;
    }

    async clear(): Promise<void> {
        try {
            await this.flush();
        } finally {
            this.discard();
        }
    }

    discard(): void {
        this.generation++;
        this.signature = '';
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        // Wait for an in-flight extraction before releasing its GPU resources.
        const levels = [...this.levels.values()];
        const context = this.context;
        this.levels.clear();
        this.context = null;
        void this.queue.catch(reportBackgroundError).then(() => {
            for (const level of levels) {
                level.texture.destroy(true);
                level.frame.container.destroy({ children: true });
            }
            context?.sprite.destroy();
            context?.observation.destroy(true);
            context?.extractor.destroy();
        });
    }

    private async saveLevel(
        levelId: string,
        level: BackgroundLevel,
        generation: number,
    ): Promise<void> {
        const context = this.context!;
        const Fog = foundry.documents
            .FogExploration as unknown as BackgroundFogClass;
        // Native load uses scene._view; an explicit level query avoids changing the user's canvas.
        // Read every shared player's history so saving a newer document never drops older observations.
        const documents = await Fog.database.get(Fog, {
            query: {
                scene: context.sceneId,
                level: levelId,
                user: context.userId,
            },
            queryOptions: {
                sharedFog: true,
                latencyMS: Number.MAX_SAFE_INTEGER,
            },
        });
        if (generation !== this.generation) return;
        // Like native FogExploration.load, register queried documents before updating them.
        // ClientDatabaseBackend resolves updates through this collection, not the queried instance.
        const collection = game.collections.get('FogExploration') as unknown as
            foundry.documents.collections.FogExplorations | undefined;
        if (!collection)
            throw new Error('Native FogExploration collection is unavailable');
        for (const document of documents) {
            if (document.id) collection.set(document.id, document);
        }
        const texture = foundry.canvas.Canvas.getRenderTexture({
            clearColor: [0, 0, 0, 1],
            textureConfiguration: context.configuration,
        });
        const sprite = new PIXI.Sprite();
        sprite.blendMode = (
            PIXI.BLEND_MODES as unknown as FoundryBlendModes
        ).MAX_COLOR;
        try {
            for (const document of documents) {
                if (
                    document.user?.isGM ||
                    document.level !== levelId ||
                    !document.explored
                )
                    continue;
                const input = document.getTexture();
                if (!input) continue;
                try {
                    if (!input.baseTexture.valid)
                        await new Promise<void>((resolve) =>
                            input.once('update', () => resolve()),
                        );
                    if (generation !== this.generation) return;
                    sprite.texture = input;
                    sprite.width = context.configuration.width;
                    sprite.height = context.configuration.height;
                    context.renderer.render(sprite, {
                        renderTexture: texture,
                        clear: false,
                    });
                } finally {
                    input.destroy(true);
                }
            }
            const revision = level.revision;
            sprite.texture = level.texture;
            sprite.width = context.configuration.width;
            sprite.height = context.configuration.height;
            context.renderer.render(sprite, {
                renderTexture: texture,
                clear: false,
            });
            const explored = await context.extractor.extract({
                texture,
                compression: 1,
                type: 'image/webp',
                quality: 0.8,
            });
            if (!explored || generation !== this.generation) return;
            const data = { explored, timestamp: Date.now() };
            const own = documents
                .filter((document) => document.user?.id === context.userId)
                .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))[0];
            const operation = { loadFog: false, share: true, render: false };
            if (own) await own.update(data, operation);
            else
                await Fog.create(
                    {
                        ...data,
                        scene: context.sceneId,
                        level: levelId,
                        user: context.userId,
                    },
                    operation,
                );
            level.savedRevision = revision;
        } finally {
            sprite.destroy();
            texture.destroy(true);
        }
    }
}

function reportBackgroundError(error: unknown): void {
    console.error(
        `[${MODULE_ID}] Unable to save background exploration`,
        error,
    );
}

function createFrame(): BackgroundFrame {
    const container = new PIXI.Container();
    const light = container.addChild(new PIXI.Container());
    const global = light.addChild(new PIXI.Container());
    const illumination = light.addChild(new PIXI.LegacyGraphics());
    const mask = light.addChild(new PIXI.LegacyGraphics());
    light.mask = mask;
    const sight = container.addChild(new PIXI.LegacyGraphics());
    illumination.blendMode = sight.blendMode = (
        PIXI.BLEND_MODES as unknown as FoundryBlendModes
    ).MAX_COLOR;
    return {
        container,
        global,
        illumination,
        mask,
        sight,
        lightingSignature: '',
    };
}
