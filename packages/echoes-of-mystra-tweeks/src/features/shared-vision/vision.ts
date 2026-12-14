import { MODULE_ID } from '../../module-id.ts';
import { type AmbientLightDocumentV14 } from '../exploration/exploration.types.js';
import {
    canShareVision,
    isPCIdentity,
    shouldEnableNewTokenSight,
} from './policy.ts';
import { isSharedView, state } from './settings.ts';
import {
    type TokenV14,
    type VisibilityV14,
    type Point,
    type TokenPointerEvent,
    type VisionSource,
    type PCVisionSource,
    type TokenDocumentV14,
} from './vision.types.js';

let isSelectionChange = false;

export function isPCToken(document: foundry.documents.TokenDocument): boolean {
    return isPCIdentity(
        {
            actorId: document.actorId,
            role: document.getFlag(MODULE_ID, 'role'),
        },
        state.pcActorIds,
    );
}

export function isSharedSource(
    token: foundry.canvas.placeables.Token,
): boolean {
    return canShareVision(
        isPCToken(token.document),
        token.document.hidden,
        token.hasSight,
        token.isPreview,
    );
}

export function refreshSources(): void {
    if (!canvas?.ready) return;
    for (const document of [...canvas.scene!.tokens, ...canvas.scene!.lights]) {
        const native = document as TokenDocumentV14 | AmbientLightDocumentV14;
        // Roster/settings edits can add a source on a deck excluded by native rendering.
        // Reuse Foundry's create/destroy lifecycle; unchanged documents allocate no promises.
        if (native.viewed !== native.rendered)
            void native
                ._refreshViewedState()
                .catch((error: unknown) =>
                    console.error(
                        `[${MODULE_ID}] Unable to refresh PC source`,
                        error,
                    ),
                );
    }
    for (const token of canvas.tokens.placeables)
        token.initializeVisionSource();
    canvas.perception.update({
        initializeVision: true,
        refreshVision: true,
        refreshLighting: true,
    });
}

export function registerVision(): void {
    const BaseTokenDocument = CONFIG.Token.documentClass;
    class SharedTokenDocument extends BaseTokenDocument {
        // boolean-name-exempt: native CanvasDocument getter.
        override get viewed(): boolean {
            return (
                super.viewed ||
                (!!this.parent?.isView &&
                    (state.isSharedVisionEnabled || state.isPreviewEnabled) &&
                    ((isPCToken(this) && this.sight.enabled) ||
                        (state.isSharedVisionEnabled &&
                            !game.user.isGM &&
                            (this.light.dim !== 0 || this.light.bright !== 0))))
            );
        }
    }
    CONFIG.Token.documentClass = SharedTokenDocument;
    const BaseScene = CONFIG.Scene.documentClass;
    class SharedScene extends BaseScene {
        override get availableLevels(): Set<foundry.documents.Level> {
            const levels = super.availableLevels;
            if (game.user.isGM || !state.isSharedVisionEnabled) return levels;
            const sharedLevels = new Set(levels);
            for (const token of this.tokens) {
                if (token.hidden || !isPCToken(token) || !token.sight.enabled)
                    continue;
                const level = this.levels.get(token.level);
                if (level) sharedLevels.add(level);
            }
            return new Set(
                Array.from(sharedLevels).sort((a, b) => a.index - b.index),
            );
        }
    }
    CONFIG.Scene.documentClass = SharedScene;
    // The local v14 source and official docs expose these methods; the declarations lag behind them.
    const BaseToken = CONFIG.Token.objectClass as typeof TokenV14;
    class SharedToken extends BaseToken {
        // boolean-name-exempt: native Foundry Token light-source method.
        protected override _isLightSource(): boolean {
            return (
                (!game.user.isGM ||
                    !canvas?.level ||
                    this.document.includedInLevel(canvas.level)) &&
                super._isLightSource()
            );
        }

        override initializeVisionSource(
            options?: Parameters<TokenV14['initializeVisionSource']>[0],
        ): void {
            // Native control/release scans every token and reinitializes all sources. Shared sources
            // are independent of selection, so skip that work while retaining native UI/occlusion.
            if (
                isSelectionChange &&
                (isSharedView() || (game.user.isGM && state.isPreviewEnabled))
            )
                return;
            super.initializeVisionSource(options);
        }

        protected override _onControl(options?: {
            // boolean-name-exempt: native Token control option.
            releaseOthers?: boolean;
            // boolean-name-exempt: native Token control option.
            pan?: boolean;
        }): void {
            const isNestedSelection = isSelectionChange;
            isSelectionChange = true;
            try {
                super._onControl(options);
            } finally {
                isSelectionChange = isNestedSelection;
            }
        }

        protected override _onRelease(options?: object): void {
            const isNestedSelection = isSelectionChange;
            isSelectionChange = true;
            try {
                super._onRelease(options);
            } finally {
                isSelectionChange = isNestedSelection;
            }
        }

        // boolean-name-exempt: native Foundry Token vision-source method.
        protected override _isVisionSource(): boolean {
            if (isSharedView())
                return !!canvas?.visibility.tokenVision && isSharedSource(this);
            if (game.user.isGM && state.isPreviewEnabled) return false;
            return super._isVisionSource();
        }

        // boolean-name-exempt: native Foundry Token shared exploration method.
        override _isFogExplorationSource(): boolean {
            if (state.isSharedVisionEnabled || state.isPreviewActive) {
                return (
                    !!canvas?.visibility.tokenVision &&
                    this.document.level === canvas.level?.id &&
                    isSharedSource(this)
                );
            }
            return super._isFogExplorationSource();
        }

        override get isVisible(): boolean {
            // Extra PC objects exist solely to retain their native vision source. Their mesh must
            // still obey the original level inclusion rules, even in normal GM view.
            if (canvas?.level && !this.document.includedInLevel(canvas.level))
                return false;
            if (!isSharedView()) return super.isVisible;
            this.detectionFilter = null;
            if (
                this.document.hidden ||
                this.isFilteredOut ||
                this._testCulled()
            )
                return false;
            if (!canvas?.visibility.tokenVision) return true;
            if (
                isSharedSource(this) &&
                this.document.level === canvas.level?.id
            )
                return true;
            return canvas.visibility.testVisibility(
                this.document.getVisibilityTestPoints(),
                { tolerance: 0, object: this },
            );
        }

        protected override _onClickLeft(event: TokenPointerEvent<this>): void {
            if (
                game.user.isGM &&
                state.isPreviewEnabled &&
                event.ctrlKey &&
                isPCToken(this.document)
            ) {
                this.control({ releaseOthers: !event.shiftKey });
                Hooks.callAll(`${MODULE_ID}.enterPreview`);
                return;
            }
            super._onClickLeft(event);
        }
    }
    CONFIG.Token.objectClass = SharedToken;

    const BaseSource = CONFIG.Canvas.visionSourceClass;
    class SharedVisionSource extends BaseSource {
        override get hasActiveLayer(): boolean {
            // Keep every source initialized. Only composite its own floor into the displayed map/fog.
            // This prevents a second deck's 2D polygon revealing the same coordinates on this deck.
            return (
                super.hasActiveLayer &&
                (!isSharedView() ||
                    this.object.document.level === canvas?.level?.id)
            );
        }
    }
    CONFIG.Canvas.visionSourceClass = SharedVisionSource;

    const BaseVisibility = CONFIG.Canvas.groups.visibility
        .groupClass as typeof VisibilityV14;
    class SharedVisibility extends BaseVisibility {
        override refresh(): void {
            super.refresh();
            if (isSharedView() && this.tokenVision) {
                // Native GM fallback reveals the map when the last source disappears.
                this.visible = true;
                canvas?.effects.toggleMaskingFilters(true);
            }
        }

        // boolean-name-exempt: native Foundry CanvasVisibility method.
        override testVisibility(
            points: Point | Point[],
            options: { tolerance?: number; object?: object | null } = {},
        ): boolean {
            if (!isSharedView()) return super.testVisibility(points, options);
            if (!canvas?.effects.visionSources.some((source) => source.active))
                return false;
            const config = this._createVisibilityTestConfig(
                Array.isArray(points) ? points : [points],
                options,
            );
            const modes = CONFIG.Canvas.detectionModes;
            // Use native detection (including walls, darkness, range, status and elevation), but no GM
            // fallback or independent ambient-light vision. Only the PC sources can observe anything.
            for (const source of canvas.effects.visionSources) {
                if (
                    !source.active ||
                    source.isBlinded ||
                    !isTokenSource(source)
                )
                    continue;
                for (const id of ['basicSight', 'lightPerception']) {
                    const mode = source.object.document.detectionModes[id];
                    if (mode && modes[id]?.testVisibility(source, mode, config))
                        return true;
                }
            }
            if (!(options.object instanceof foundry.canvas.placeables.Token))
                return false;
            for (const source of canvas.effects.visionSources) {
                if (!source.active || !isTokenSource(source)) continue;
                for (const [id, mode] of Object.entries(
                    source.object.document.detectionModes,
                )) {
                    if (id === 'basicSight' || id === 'lightPerception')
                        continue;
                    const detection = modes[id];
                    if (detection?.testVisibility(source, mode, config)) {
                        options.object.detectionFilter =
                            (
                                detection.constructor as typeof foundry.canvas.perception.DetectionMode
                            ).getDetectionFilter() ?? null;
                        return true;
                    }
                }
            }
            return false;
        }
    }
    CONFIG.Canvas.groups.visibility.groupClass = SharedVisibility;

    const BaseDoor = CONFIG.Canvas.doorControlClass;
    class PreviewDoor extends BaseDoor {
        override get isVisible(): boolean {
            if (
                state.isPreviewActive &&
                this.wall.document.door === CONST.WALL_DOOR_TYPES.SECRET
            )
                return false;
            return super.isVisible;
        }
    }
    CONFIG.Canvas.doorControlClass = PreviewDoor;

    const BaseNote = CONFIG.Note.objectClass;
    class PreviewNote extends BaseNote {
        override get isVisible(): boolean {
            if (state.isPreviewActive) {
                const entry = this.document.page ?? this.document.entry;
                if (
                    !entry ||
                    !game.users.some(
                        (user) =>
                            !user.isGM &&
                            entry.testUserPermission(user, 'LIMITED'),
                    )
                )
                    return false;
            }
            return super.isVisible;
        }
    }
    CONFIG.Note.objectClass = PreviewNote;

    Hooks.on('visibilityRefresh', restrictLightVision);
    Hooks.on(`${MODULE_ID}.sourcesChanged`, refreshSources);
    Hooks.on('preCreateToken', (...args: unknown[]) => {
        const [document] = args;
        if (!(document instanceof foundry.documents.TokenDocument)) return;
        if (!game.user.isGM || !state.isPCVisionDefaultEnabled) return;
        document.updateSource({
            'sight.enabled': shouldEnableNewTokenSight(
                isPCToken(document),
                document.sight.enabled,
            ),
        });
    });
}

function restrictLightVision(): void {
    if (!isSharedView() || !canvas?.visibility.vision) return;
    const mask = canvas.visibility.vision.light.mask;
    // The native light mask may contain ambient lights configured to provide independent vision.
    // Redraw just the small PC mask list, reusing native polygons without recomputing any vision.
    mask.clear().beginFill(0xff0000);
    for (const source of canvas.effects.visionSources) {
        if (
            source.hasActiveLayer &&
            !source.isBlinded &&
            !source.isPreview &&
            source.lightRadius > 0
        )
            mask.drawShape(source.light);
    }
}

function isTokenSource(source: VisionSource): source is PCVisionSource {
    return source.object instanceof foundry.canvas.placeables.Token;
}
