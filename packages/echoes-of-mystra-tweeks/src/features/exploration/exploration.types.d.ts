/** Native v14.369/370 additions not yet present in the installed declaration package. */
export interface FogDocumentV14 extends foundry.documents.FogExploration {
    level: string;
}

export declare class FogManagerV14
    extends foundry.canvas.perception.FogManager
{
    // boolean-name-exempt: native Foundry v14 FogManager getter.
    get sharedExploration(): boolean;
    _handleReset(): Promise<void>;
    protected _unionizeSharedExploration(
        fogs: FogDocumentV14[],
    ): Promise<{ texture: PIXI.RenderTexture; updateData: object | null }>;
}

/** v14 canvas documents can be retained without changing their level membership. */
export declare class AmbientLightDocumentV14 extends foundry.documents
    .AmbientLightDocument<foundry.documents.Scene | null> {
    // boolean-name-exempt: native CanvasDocument getter.
    get viewed(): boolean;
    _refreshViewedState(): Promise<void>;
}

/** v14 level inference is not yet declared by the installed Canvas types. */
export interface CanvasLevelsV14 extends foundry.canvas.Canvas {
    inferLevelFromElevation(elevation: number): foundry.documents.Level;
}

export declare class VisibilityFilterV14
    extends foundry.canvas.rendering.filters.VisibilityFilter
{
    static _createFragmentShader(options: {
        // boolean-name-exempt: native Foundry visibility shader option.
        persistentVision?: boolean;
    }): string;
}
