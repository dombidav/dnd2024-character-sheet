import { SettingsUtils } from '@template/foundry-core';
import { MODULE_ID } from '../../module-id.ts';
import { type FeatureState } from './vision.types.js';

export const state: FeatureState = {
    isSharedVisionEnabled: true,
    isPCVisionDefaultEnabled: true,
    isPreviewEnabled: true,
    isLOSEnabled: true,
    isExplorationEnabled: true,
    isPreviewActive: false,
    isPreviewLoading: false,
    pcActorIds: new Set(),
};

export const verbose = SettingsUtils.withVerboseMode({ prefix: MODULE_ID });

export function registerSettings(): void {
    for (const [key, name, hint, scope] of [
        [
            'isSharedVisionEnabled',
            'Shared Vision',
            'Share the sight of the explicitly configured PCs. Actor permissions are unchanged.',
            'world',
        ],
        [
            'isPCVisionDefaultEnabled',
            'PC vision defaults',
            'Enable sight on newly created PC tokens. Preserve manually enabled NPC sight; existing tokens are never rewritten.',
            'world',
        ],
        [
            'isPreviewEnabled',
            'GM vision preview',
            'Offer an explicit, local preview of the entire party. Plain selection keeps the normal GM view.',
            'world',
        ],
        [
            'isLOSEnabled',
            'Ruler LOS feedback',
            'Show wall-only line of sight for the active straight ruler segment on the viewed level.',
            'client',
        ],
        [
            'isExplorationEnabled',
            'Exploration display',
            'Black unexplored areas, grey explored map, and reversible scene-wide Explored region.',
            'world',
        ],
    ] as const) {
        game.settings.register(MODULE_ID, key, {
            name,
            hint,
            scope,
            config: true,
            type: Boolean,
            default: true,
            onChange: () => {
                loadSettings();
                Hooks.callAll(`${MODULE_ID}.settingsChanged`);
            },
        });
    }
    game.settings.register(MODULE_ID, 'pcActorIds', {
        name: 'PC Actor IDs',
        scope: 'world',
        config: false,
        type: String,
        default: '[]',
        onChange: () => {
            loadSettings();
            Hooks.callAll(`${MODULE_ID}.sourcesChanged`);
        },
    });
    game.settings.register(MODULE_ID, 'isVerbose', {
        name: 'Verbose mode',
        hint: 'Write detailed diagnostic messages to the browser console.',
        scope: 'client',
        type: Boolean,
        config: true,
        default: false,
        onChange: (value: unknown) => verbose.initialize(value === true),
    });
}

export function loadSettings(): void {
    for (const key of [
        'isSharedVisionEnabled',
        'isPCVisionDefaultEnabled',
        'isPreviewEnabled',
        'isLOSEnabled',
        'isExplorationEnabled',
    ] as const) {
        const value: unknown = game.settings.get(MODULE_ID, key);
        state[key] = value === true;
    }
    const saved: unknown = game.settings.get(MODULE_ID, 'pcActorIds');
    let ids: unknown = [];
    try {
        ids = typeof saved === 'string' ? JSON.parse(saved) : saved;
    } catch {
        /* Invalid old settings are treated as an empty roster. */
    }
    state.pcActorIds = new Set(
        Array.isArray(ids)
            ? ids.filter((id): id is string => typeof id === 'string')
            : [],
    );
    const isVerbose: unknown = game.settings.get(MODULE_ID, 'isVerbose');
    verbose.initialize(isVerbose === true);
}

export function isSharedView(): boolean {
    return (
        state.isPreviewActive ||
        (!game.user.isGM && state.isSharedVisionEnabled)
    );
}
