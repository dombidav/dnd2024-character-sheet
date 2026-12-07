/** Native v14.369/370 additions not yet present in the installed declaration package. */
export interface FogDocumentV14 extends foundry.documents.FogExploration {
    level: string;
}

export declare class FogManagerV14
    extends foundry.canvas.perception.FogManager
{
    // boolean-name-exempt: native Foundry v14 FogManager getter.
    get sharedExploration(): boolean;
    protected _unionizeSharedExploration(
        fogs: FogDocumentV14[],
    ): Promise<{ texture: PIXI.RenderTexture; updateData: object | null }>;
}

export declare class VisibilityFilterV14
    extends foundry.canvas.rendering.filters.VisibilityFilter
{
    static _createFragmentShader(options: {
        // boolean-name-exempt: native Foundry visibility shader option.
        persistentVision?: boolean;
    }): string;
}
