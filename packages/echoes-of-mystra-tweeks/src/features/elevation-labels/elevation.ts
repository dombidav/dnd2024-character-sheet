import { MODULE_ID } from '../../module-id.ts';

let isConditionalElevationEnabled = true;

export function registerElevationLabels(): void {
    game.settings.register(MODULE_ID, 'isConditionalElevationEnabled', {
        name: 'Conditional token elevation',
        hint: 'Show token elevation labels only while flying, burrowing or falling. Does not change token elevation.',
        scope: 'world',
        config: true,
        type: Boolean,
        default: true,
        onChange: updateElevationSetting,
    });
    const BaseToken = CONFIG.Token.objectClass;
    class ConditionalElevationToken extends BaseToken {
        #canShowElevation = true;

        protected override _getTooltipText(): string {
            this.#canShowElevation =
                !isConditionalElevationEnabled ||
                hasElevationStatus(this.actor?.statuses);
            return this.#canShowElevation ? super._getTooltipText() : '';
        }

        protected override _refreshEffects(): void {
            super._refreshEffects();
            const canShowElevation =
                !isConditionalElevationEnabled ||
                hasElevationStatus(this.actor?.statuses);
            // Actor/effect updates already redraw native effect icons. Refresh text only when
            // eligibility changes, avoiding font measurement on unrelated effect/HP updates.
            if (canShowElevation !== this.#canShowElevation)
                this.renderFlags.set({ refreshTooltip: true });
        }
    }
    CONFIG.Token.objectClass = ConditionalElevationToken;
}

export function loadElevationSetting(): void {
    updateElevationSetting(
        game.settings.get(MODULE_ID, 'isConditionalElevationEnabled'),
    );
}

function hasElevationStatus(
    statuses: ReadonlySet<string> | undefined,
): boolean {
    return (
        !!statuses &&
        (statuses.has('flying') ||
            statuses.has('burrowing') ||
            statuses.has('falling'))
    );
}

function updateElevationSetting(value: unknown): void {
    const isEnabled = value === true;
    if (isEnabled === isConditionalElevationEnabled) return;
    isConditionalElevationEnabled = isEnabled;
    if (!canvas?.ready) return;
    for (const token of canvas.tokens.placeables)
        token.renderFlags.set({ refreshTooltip: true });
    if (!canvas.tokens.preview) return;
    for (const token of canvas.tokens.preview.children) {
        if (token instanceof foundry.canvas.placeables.Token)
            token.renderFlags.set({ refreshTooltip: true });
    }
}
