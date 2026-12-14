import { MODULE_ID } from '../../module-id.ts';
import { state } from '../shared-vision/settings.ts';
import {
    type FogManagerV14,
    type FogDocumentV14,
    type VisibilityFilterV14,
    type AmbientLightDocumentV14,
    type CanvasLevelsV14,
} from './exploration.types.js';
import { type FoundryBlendModes } from '../shared-vision/vision.types.js';
import { BackgroundExploration } from './background.ts';
import { type Point, type ElevatedPoint } from '@common/_types.mjs';

export function registerExploration(): void {
    const background = new BackgroundExploration();
    const BaseLightDocument = CONFIG.AmbientLight
        .documentClass as typeof AmbientLightDocumentV14;
    class SharedLightDocument extends BaseLightDocument {
        // boolean-name-exempt: native CanvasDocument getter.
        override get viewed(): boolean {
            return (
                super.viewed ||
                (!!this.parent?.isView &&
                    !game.user.isGM &&
                    state.isSharedVisionEnabled)
            );
        }
    }
    CONFIG.AmbientLight.documentClass = SharedLightDocument;
    const BaseLight = CONFIG.Canvas.lightSourceClass;
    class LevelLight extends BaseLight {
        // boolean-name-exempt: native source visibility-test method.
        override testPoint(point: ElevatedPoint): boolean {
            const level = (canvas as CanvasLevelsV14).inferLevelFromElevation(
                point.elevation,
            );
            return (
                (!this.object || this.object.document.includedInLevel(level)) &&
                super.testPoint(point)
            );
        }
        override drawMeshes(): ReturnType<
            InstanceType<typeof BaseLight>['drawMeshes']
        > {
            if (
                canvas?.level &&
                this.object &&
                !this.object.document.includedInLevel(canvas.level)
            )
                // Native EffectsCanvasGroup accepts missing meshes; installed types require every key.
                return {} as ReturnType<
                    InstanceType<typeof BaseLight>['drawMeshes']
                >;
            return super.drawMeshes();
        }
        override get hasActiveLayer(): boolean {
            return (
                super.hasActiveLayer &&
                (!canvas?.level ||
                    !this.object ||
                    this.object.document.includedInLevel(canvas.level))
            );
        }
    }
    CONFIG.Canvas.lightSourceClass = LevelLight;
    const BaseDarkness = CONFIG.Canvas.darknessSourceClass;
    class LevelDarkness extends BaseDarkness {
        override drawMeshes(): ReturnType<
            InstanceType<typeof BaseDarkness>['drawMeshes']
        > {
            if (
                canvas?.level &&
                this.object &&
                !this.object.document.includedInLevel(canvas.level)
            )
                // Native EffectsCanvasGroup accepts missing meshes; installed types require every key.
                return {} as ReturnType<
                    InstanceType<typeof BaseDarkness>['drawMeshes']
                >;
            return super.drawMeshes();
        }
        // boolean-name-exempt: native source visibility-test method.
        override testPoint(point: Point & Partial<ElevatedPoint>): boolean {
            // Native darkness is vertically unbounded. Retained off-deck sources must not blind
            // PCs on unrelated decks merely because their two-dimensional coordinates overlap.
            const level =
                point.elevation === undefined
                    ? canvas?.level
                    : (canvas as CanvasLevelsV14).inferLevelFromElevation(
                          point.elevation,
                      );
            return (
                (!level ||
                    !this.object ||
                    this.object.document.includedInLevel(level)) &&
                super.testPoint(point)
            );
        }
        override get hasActiveLayer(): boolean {
            return (
                super.hasActiveLayer &&
                (!canvas?.level ||
                    !this.object ||
                    this.object.document.includedInLevel(canvas.level))
            );
        }
    }
    CONFIG.Canvas.darknessSourceClass = LevelDarkness;
    Hooks.on('visibilityRefresh', () => background.capture());
    Hooks.on('canvasReady', () => background.capture());
    for (const hook of [
        'createRegion',
        'updateRegion',
        'deleteRegion',
        'createRegionBehavior',
        'updateRegionBehavior',
        'deleteRegionBehavior',
    ])
        Hooks.on(hook, () => background.invalidate());
    // Verified against v14.369 installed source and official v14.370 API documentation.
    const BaseFog = CONFIG.Canvas.fogManager as typeof FogManagerV14;
    class PlayerFog extends BaseFog {
        override async clear(): Promise<void> {
            try {
                await background.clear();
            } finally {
                await super.clear();
            }
        }

        override async _handleReset(): Promise<void> {
            background.discard();
            await super._handleReset();
        }
        override commit(): void {
            if (state.isPreviewActive || state.isPreviewLoading) return;
            super.commit();
        }

        protected override async _unionizeSharedExploration(
            fogs: FogDocumentV14[],
        ): Promise<{ texture: PIXI.RenderTexture; updateData: object | null }> {
            if (!state.isPreviewActive)
                return super._unionizeSharedExploration(fogs);
            // Do not call the native union here: for GMs it deliberately adds their private fog.
            const texture = foundry.canvas.Canvas.getRenderTexture({
                clearColor: [0, 0, 0, 1],
                textureConfiguration: this.textureConfiguration,
            });
            const sprite = new PIXI.Sprite();
            // Foundry registers MAX_COLOR at renderer initialization; upstream PIXI typings omit it.
            sprite.blendMode = (
                PIXI.BLEND_MODES as unknown as FoundryBlendModes
            ).MAX_COLOR;
            sprite.width = this.textureConfiguration.width;
            sprite.height = this.textureConfiguration.height;
            try {
                for (const fog of fogs) {
                    if (
                        fog.user?.isGM ||
                        !fog.explored ||
                        fog.level !== canvas?.level?.id
                    )
                        continue;
                    const input = fog.getTexture();
                    if (!input) continue;
                    try {
                        if (!input.baseTexture.valid)
                            await new Promise<void>((resolve) =>
                                input.once('update', () => resolve()),
                            );
                        sprite.texture = input;
                        sprite.width = this.textureConfiguration.width;
                        sprite.height = this.textureConfiguration.height;
                        canvas?.app.renderer.render(sprite, {
                            renderTexture: texture,
                            clear: false,
                        });
                    } finally {
                        input.destroy(true);
                    }
                }
            } catch (error) {
                texture.destroy(true);
                throw error;
            } finally {
                sprite.destroy();
            }
            return { texture, updateData: null };
        }
    }
    CONFIG.Canvas.fogManager = PlayerFog;

    const BaseFilter = CONFIG.Canvas
        .visibilityFilter as typeof VisibilityFilterV14;
    class ExplorationFilter extends BaseFilter {
        static override _createFragmentShader(options: {
            // boolean-name-exempt: native Foundry visibility shader option.
            persistentVision?: boolean;
        }): string {
            const shader = super._createFragmentShader(options);
            if (options.persistentVision) return shader;
            // A shader-only override adds no reveal polygons to FogManager.commit. Actual history
            // continues recording while the artificial baseline is on, so removing it is lossless.
            return shader
                .replace(
                    'void main() {',
                    'uniform bool eomExploration;\nuniform bool eomExploredRegion;\nvoid main() {',
                )
                .replace(
                    'vec4 fow = mix(unexplored, explored, max(r,v));',
                    `
                    if (eomExploration) {
                        float grey = dot(baseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) * 0.55;
                        explored = vec4(vec3(grey), 1.0);
                        unexplored = vec4(0.0, 0.0, 0.0, 1.0);
                    }
                    vec4 fow = mix(unexplored, explored, max(max(r,v), eomExploredRegion ? 1.0 : 0.0));`,
                );
        }

        override apply(
            ...args: Parameters<InstanceType<typeof BaseFilter>['apply']>
        ): void {
            this.uniforms.eomExploration =
                state.isExplorationEnabled &&
                (!game.user.isGM || state.isPreviewActive);
            this.uniforms.eomExploredRegion =
                this.uniforms.eomExploration &&
                canvas?.scene?.getFlag(MODULE_ID, 'isExploredRegion') === true;
            super.apply(...args);
        }
    }
    CONFIG.Canvas.visibilityFilter = ExplorationFilter;
}
