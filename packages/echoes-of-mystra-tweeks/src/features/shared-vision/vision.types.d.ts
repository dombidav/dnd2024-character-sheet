export interface FeatureState {
    isSharedVisionEnabled: boolean;
    isPCVisionDefaultEnabled: boolean;
    isPreviewEnabled: boolean;
    isLOSEnabled: boolean;
    isExplorationEnabled: boolean;
    isPreviewActive: boolean;
    isPreviewLoading: boolean;
    pcActorIds: ReadonlySet<string>;
}

export interface PCIdentity {
    actorId: string | null;
    role: unknown;
}

/** v14.369/370 APIs missing from @dfreds/foundry-types 14.369.1. */
export declare class TokenV14 extends foundry.canvas.placeables.Token {
    get isFilteredOut(): boolean;
    // boolean-name-exempt: native Foundry Token culling method.
    protected _testCulled(): boolean;
    // boolean-name-exempt: native Foundry Token shared exploration method.
    _isFogExplorationSource(): boolean;
}

/** Native v14 canvas lifecycle for documents outside the currently displayed deck. */
export declare class TokenDocumentV14 extends foundry.documents.TokenDocument {
    // boolean-name-exempt: native CanvasDocument getter.
    get viewed(): boolean;
    _refreshViewedState(): Promise<void>;
}

export interface SceneV14 extends foundry.documents.Scene {
    fog: { mode: number };
    _view: string | null;
}

export interface VisibilityTestConfig extends CanvasVisibilityTestConfiguration {
    level: foundry.documents.Level;
}

export declare class VisibilityV14
    extends foundry.canvas.groups.CanvasVisibility
{
    _createVisibilityTestConfig(
        points: Point | Point[],
        options?: { tolerance?: number; object?: object | null },
    ): VisibilityTestConfig;
}
import { type Point } from '@common/_types.mjs';
import {
    type CanvasVisibilityTestConfiguration,
    type TokenPointerEvent,
    type TokenDetectionMode,
} from '@client/_types.mjs';
import {
    type FogManagerV14,
    type VisibilityFilterV14,
    type AmbientLightDocumentV14,
} from '../exploration/exploration.types.js';

/** Only the verified CONFIG surfaces consumed by this module. */
export interface CampaignConfig {
    ui: { notifications: typeof foundry.applications.ui.Notifications };
    AmbientLight: {
        documentClass: typeof AmbientLightDocumentV14;
    };
    Note: {
        objectClass: typeof foundry.canvas.placeables.Note<foundry.documents.NoteDocument>;
    };
    Scene: { documentClass: typeof foundry.documents.Scene };
    Token: {
        objectClass: typeof TokenV14;
        documentClass: typeof TokenDocumentV14;
    };
    Canvas: {
        lightSourceClass: typeof foundry.canvas.sources.PointLightSource<
            | foundry.canvas.placeables.Token
            | foundry.canvas.placeables.AmbientLight
        >;
        darknessSourceClass: typeof foundry.canvas.sources.PointDarknessSource<
            | foundry.canvas.placeables.Token
            | foundry.canvas.placeables.AmbientLight
        >;
        visionSourceClass: typeof foundry.canvas.sources.PointVisionSource<foundry.canvas.placeables.Token>;
        fogManager: typeof FogManagerV14;
        visibilityFilter: typeof VisibilityFilterV14;
        doorControlClass: typeof foundry.canvas.containers.DoorControl;
        rulerClass: typeof foundry.canvas.interaction.Ruler;
        groups: { visibility: { groupClass: typeof VisibilityV14 } };
        detectionModes: Record<string, DetectionModeV14>;
        polygonBackends: {
            sight: typeof foundry.canvas.geometry.ClockwiseSweepPolygon;
        };
    };
}

export { type Point, type TokenPointerEvent };

export interface FoundryBlendModes {
    MAX_COLOR: PIXI.BLEND_MODES;
}

export type VisionSource = foundry.canvas.sources.PointVisionSource<
    foundry.canvas.placeables.Token | foundry.canvas.placeables.AmbientLight
>;
export type PCVisionSource =
    foundry.canvas.sources.PointVisionSource<foundry.canvas.placeables.Token>;

/** v14 stores the detection ID as the record key, rather than in every mode's data. */
export declare class DetectionModeV14
    extends foundry.canvas.perception.DetectionMode
{
    // boolean-name-exempt: native Foundry detection-mode method.
    override testVisibility(
        source: PCVisionSource,
        mode: Omit<TokenDetectionMode, 'id'>,
        config: CanvasVisibilityTestConfiguration,
    ): boolean;
}
