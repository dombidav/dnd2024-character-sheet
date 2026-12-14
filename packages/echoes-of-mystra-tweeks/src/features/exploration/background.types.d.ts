import { type CanvasVisibilityTextureConfiguration } from '@client/_types.mjs';
import { type FogDocumentV14 } from './exploration.types.js';
import { type LightSourceData } from '@client/canvas/sources/base-light-source.mjs';

export interface BackgroundLevel {
    frame: BackgroundFrame;
    signature: string;
    texture: PIXI.RenderTexture;
    revision: number;
    savedRevision: number;
}

/** Explicit-level database query, verified in v14 FogExploration.load. */
export interface BackgroundFogClass {
    database: {
        get(
            documentClass: BackgroundFogClass,
            operation: {
                query: { scene: string; level: string; user: string };
                queryOptions: {
                    // boolean-name-exempt: native v14 database query option.
                    sharedFog: boolean;
                    latencyMS: number;
                };
            },
        ): Promise<FogDocumentV14[]>;
    };
    create(
        data: object,
        operation: object,
    ): Promise<FogDocumentV14 | undefined>;
}

export interface BackgroundContext {
    observation: PIXI.RenderTexture;
    sprite: PIXI.Sprite;
    sceneId: string;
    userId: string;
    configuration: CanvasVisibilityTextureConfiguration;
    renderer: PIXI.Renderer;
    extractor: TextureExtractorV14;
}

/** v14 destroy also unregisters the renderer runner and terminates the compression worker. */
export interface TextureExtractorV14 extends foundry.canvas.TextureExtractor {
    destroy(): void;
}

/** Reused graphics avoid allocating WebGL buffers during native token animation. */
export interface BackgroundFrame {
    container: PIXI.Container;
    global: PIXI.Container;
    illumination: PIXI.LegacyGraphics;
    mask: PIXI.LegacyGraphics;
    sight: PIXI.LegacyGraphics;
    lightingSignature: string;
}

/** GlobalLightSource inherits an overly broad data type in the installed declarations. */
export interface GlobalLightV14
    extends foundry.canvas.sources.GlobalLightSource {
    data: LightSourceData & { darkness: { min: number; max: number } };
}

/** v14 PolygonTree supersedes the older RegionPolygonTree declaration. */
export interface RegionTreeV14 {
    drawShape(graphics: PIXI.Graphics): void;
}
