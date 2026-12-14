import { type GlobalLightV14, type RegionTreeV14 } from './background.types.js';
import { type FoundryBlendModes } from '../shared-vision/vision.types.js';

/** Draw native global illumination and native darkness-region geometry for one deck. */
export function drawGlobalIllumination(
    levelId: string,
    container: PIXI.Container,
): void {
    const global = canvas!.environment.globalLightSource as GlobalLightV14;
    if (!global.active) return;
    const blend = (PIXI.BLEND_MODES as unknown as FoundryBlendModes).MAX_COLOR;
    const baseline = container.addChild(new PIXI.LegacyGraphics());
    baseline.blendMode = blend;
    const { min, max } = global.data.darkness;
    const darkness = canvas!.environment.darknessLevel;
    if (darkness >= min && darkness <= max)
        baseline.beginFill(0xff0000).drawShape(global.shape).endFill();
    const level = canvas!.scene!.levels.get(levelId);
    if (!level) return;
    const regions = [];
    let shader: foundry.canvas.rendering.shaders.IlluminationDarknessLevelRegionShader | null =
        null;
    try {
        for (const region of canvas!.scene!.regions) {
            if (
                !region.includedInLevel(levelId) ||
                region.elevation.bottom > level.elevation.base ||
                region.elevation.top < level.elevation.base
            )
                continue;
            for (const behavior of region.behaviors) {
                if (
                    !behavior.active ||
                    !(
                        behavior.system instanceof
                        foundry.data.regionBehaviors
                            .AdjustDarknessLevelRegionBehaviorType
                    )
                )
                    continue;
                shader ??=
                    foundry.canvas.rendering.shaders.IlluminationDarknessLevelRegionShader.create(
                        {},
                    ) as foundry.canvas.rendering.shaders.IlluminationDarknessLevelRegionShader;
                shader.mode = behavior.system.mode ?? 0;
                shader.modifier = behavior.system.modifier;
                regions.push({ region, darkness: shader.darknessLevel });
            }
        }
    } finally {
        shader?.destroy();
    }
    // Native illumination sorts descending, so the brightest overlapping region wins.
    regions.sort((a, b) => b.darkness - a.darkness);
    for (const entry of regions) {
        const graphics = container.addChild(new PIXI.LegacyGraphics());
        graphics.blendMode =
            entry.darkness >= min && entry.darkness <= max
                ? blend
                : PIXI.BLEND_MODES.ERASE;
        graphics.beginFill(0xff0000);
        // v14 replaced RegionPolygonTree with PolygonTree; the installed declarations lag behind.
        (entry.region.polygonTree as unknown as RegionTreeV14).drawShape(
            graphics,
        );
        graphics.endFill();
    }
}
