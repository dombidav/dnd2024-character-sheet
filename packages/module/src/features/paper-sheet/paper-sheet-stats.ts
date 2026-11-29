import { MODULE_ID } from '../../module-id.ts';
import { hasKey } from './paper-sheet-data.ts';
import {
    type PaperActor,
    type PaperDialogHost,
    type PaperStat,
    type PaperStatChange,
    type PaperStatChangeOptions,
} from './paper-sheet.types.js';

// v14 validates effect types as dot-delimited alphanumeric segments.
const statChangeType = `${MODULE_ID.replaceAll('-', '')}.statoverride`;
const statFlag = 'statOverride';
const stats = {
    initiative: {
        label: 'Initiative',
        path: 'system.attributes.init.total',
        phase: 'final',
    },
    perception: {
        label: 'Passive Perception',
        path: 'system.skills.prc.passive',
        phase: 'final',
    },
    proficiency: {
        label: 'Proficiency Bonus',
        path: 'system.attributes.prof',
        phase: 'initial',
    },
    ac: {
        label: 'Armor Class',
        path: 'system.attributes.ac.value',
        phase: 'final',
    },
    speed: {
        label: 'Walking Speed',
        path: 'system.attributes.movement.speeds.walk',
        phase: 'final',
    },
} as const;
const statsByPath = new Map<string, string>(
    Object.entries(stats).map(([key, stat]) => [stat.path, key]),
);
const automatic = new WeakMap<object, Partial<Record<PaperStat, number>>>();

function numberAt(doc: object, path: string): number {
    const value: unknown = foundry.utils.getProperty(doc, path);
    return typeof value === 'number' ? value : 0;
}

function evaluateOverride(
    formula: string,
    data: Record<string, unknown>,
    key: PaperStat,
): number {
    const { Roll } = foundry.dice;
    const resolved = Roll.replaceFormulaData(formula, data, {
        missing: '__missing__',
        warn: false,
    });
    if (resolved.includes('__missing__'))
        throw new Error('The formula refers to an unavailable value.');
    const roll = new Roll(resolved);
    if (!roll.isDeterministic) throw new Error('Use a formula without dice.');
    const value = roll.evaluateSync().total;
    if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        (key !== 'speed' && !Number.isSafeInteger(value)) ||
        (key !== 'initiative' && value < 0)
    )
        throw new Error(
            'The formula must produce a valid numeric value for this statistic.',
        );
    return value;
}

function applyStatChange(
    doc: object,
    change: PaperStatChange,
    options: PaperStatChangeOptions = {},
): Record<string, unknown> {
    const key = change.key && statsByPath.get(change.key);
    if (
        !(doc instanceof Actor) ||
        doc.type !== 'character' ||
        !hasKey(stats, key)
    )
        return {};
    const { path } = stats[key];
    const base = numberAt(doc, path);
    let value: number;
    try {
        value = evaluateOverride(
            change.value,
            options.replacementData ?? doc.getRollData(),
            key,
        );
    } catch {
        // A formula whose referenced data no longer exists leaves native calculation in effect.
        return {};
    }
    const changes: Record<string, number> = { [path]: value };
    if (key === 'initiative') {
        // Native initiative uses .mod for its roll and .score when using a fixed initiative score.
        const difference = value - base;
        for (const path of [
            'system.attributes.init.mod',
            'system.attributes.init.score',
        ]) {
            changes[path] = numberAt(doc, path) + difference;
        }
    } else if (key === 'speed') {
        changes['system.attributes.movement.speed'] = value;
        const speeds: unknown = foundry.utils.getProperty(
            doc,
            'system.attributes.movement.speeds',
        );
        if (speeds && typeof speeds === 'object') {
            let max = value;
            for (const [kind, speed] of Object.entries(speeds)) {
                if (
                    kind !== 'walk' &&
                    kind !== 'jump' &&
                    typeof speed === 'number'
                )
                    max = Math.max(max, speed);
            }
            changes['system.attributes.movement.max'] = max;
        }
    }
    if (options.modifyTarget !== false) {
        const values = automatic.get(doc) ?? {};
        values[key] = base;
        automatic.set(doc, values);
        for (const [path, value] of Object.entries(changes))
            foundry.utils.setProperty(doc, path, value);
    }
    return changes;
}

export function registerStatOverride(): void {
    // The installed declarations omit the v14 global CONFIG and its Active Effect change registry.
    const config: unknown = Reflect.get(globalThis, 'CONFIG');
    if (!config || typeof config !== 'object' || !('ActiveEffect' in config))
        return;
    const effects = config.ActiveEffect;
    if (
        effects &&
        typeof effects === 'object' &&
        'changeTypes' in effects &&
        effects.changeTypes &&
        typeof effects.changeTypes === 'object'
    ) {
        Object.assign(effects.changeTypes, {
            [statChangeType]: {
                label: 'Paper Sheet Override',
                defaultPriority: 100,
                handler: applyStatChange,
            },
        });
    }
}

function getBreakdown(
    actor: PaperActor,
    key: PaperStat,
    base: number,
): string[] {
    const at = (path: string) => numberAt(actor, `system.${path}`);
    const source = (path: string): unknown =>
        foundry.utils.getProperty(actor._source, `system.${path}`);
    const prepared = (path: string): unknown =>
        foundry.utils.getProperty(actor, `system.${path}`);
    switch (key) {
        case 'ac': {
            const prefix = 'attributes.ac';
            const formula = prepared(`${prefix}.formula`);
            const override = prepared(`${prefix}.override`);
            return Number.isFinite(override)
                ? [`D&D override = ${override}`]
                : [
                      typeof formula === 'string'
                          ? `${formula} = ${at(`${prefix}.base`)} base`
                          : `Base ${at(`${prefix}.base`)}`,
                      `Shield ${at(`${prefix}.shield`)} + bonus ${at(`${prefix}.bonus`)} + cover ${at(`${prefix}.cover`)} · minimum ${at(`${prefix}.min`)}`,
                  ];
        }
        case 'initiative': {
            const prefix = 'attributes.init';
            const mod = at(`${prefix}.mod`) - (at(`${prefix}.total`) - base);
            const prof = at(`${prefix}.prof.flat`);
            const bonusFormula = source(`${prefix}.roll.bonus`);
            return [
                `Ability ${mod} + proficiency ${prof} + other adjustments ${base - mod - prof}`,
                ...(typeof bonusFormula === 'string' && bonusFormula
                    ? [`Initiative bonus formula: ${bonusFormula}`]
                    : []),
            ];
        }
        case 'perception': {
            const mod = at('skills.prc.mod');
            const prof = at('skills.prc.prof.flat');
            const bonus = at('skills.prc.bonus');
            return [
                `Ability ${mod} + proficiency ${prof} + check bonuses ${bonus} + passive base and adjustments ${base - mod - prof - bonus}`,
            ];
        }
        case 'proficiency':
            return [
                `floor((level + 7) / 4), level ${actor.system.details.level}`,
            ];
        case 'speed': {
            const walk =
                source('attributes.movement.speeds.walk') ||
                prepared('attributes.movement.fromSpecies.walk') ||
                0;
            const bonus = prepared('attributes.movement.bonus');
            return [
                `Base walking speed: ${walk} ${actor.system.attributes.movement.units}`,
                `Movement bonus: ${bonus || 0} · multiplier: ${at('attributes.movement.multiplier')}`,
                'The automatic result includes conditions, armor and encumbrance.',
            ];
        }
    }
}

export async function openStatEditor(
    host: PaperDialogHost,
    actor: PaperActor,
    key: string | undefined,
): Promise<void> {
    if (!hasKey(stats, key) || !actor.isOwner) return;
    const { label, path, phase } = stats[key];
    const getEffect = () =>
        actor.effects.find(
            (effect) => effect.getFlag(MODULE_ID, statFlag) === key,
        );
    const prior = getEffect();
    const isMatchingChange = (change: Pick<PaperStatChange, 'key' | 'type'>) =>
        change.key === path && change.type === statChangeType;
    const initial = prior?.system.changes.find(isMatchingChange)?.value ?? '';
    const current = numberAt(actor, path);
    const isApplied =
        prior && actor.appliedEffects.some((effect) => effect.id === prior.id);
    const base =
        (isApplied ? automatic.get(actor)?.[key] : undefined) ?? current;
    const escape = foundry.utils.escapeHTML;
    const content = `
        <p><strong>Current:</strong> ${current} · <strong>Automatic:</strong> ${base}</p>
        <ul>${getBreakdown(actor, key, base)
            .map((line) => `<li>${escape(line)}</li>`)
            .join('')}</ul>
        <div class="form-group"><label>Override</label><div class="form-fields">
            <input name="override" type="text" value="${escape(initial)}" aria-label="${label} override" placeholder="Automatic" maxlength="200" autofocus>
        </div><p class="hint">Enter a number or a deterministic Foundry formula. Clear the field to use the automatic value.${key === 'proficiency' ? ' Proficiency formulas can use base actor data such as @details.level and @abilities.str.value.' : ' Example: 10 + @abilities.dex.mod.'}</p></div>
    `;
    const dialog = new foundry.applications.api.DialogV2({
        window: { title: `Configure ${label}` },
        position: { width: 420 },
        content,
        buttons: [
            {
                action: 'save',
                label: 'Save',
                default: true,
                callback: async (
                    _event: PointerEvent | SubmitEvent,
                    button: HTMLButtonElement,
                ) => {
                    if (!actor.isOwner) return;
                    const field = button.form?.querySelector<HTMLInputElement>(
                        'input[name="override"]',
                    );
                    if (!field) return;
                    const formula = field.value.trim();
                    const effect = getEffect();
                    if (
                        effect?.id !== prior?.id ||
                        (effect?.system.changes.find(isMatchingChange)?.value ??
                            '') !== initial
                    ) {
                        throw new Error(
                            'The override changed. Reopen the editor and try again.',
                        );
                    }
                    if (!formula) {
                        if (effect) await effect.delete();
                        return;
                    }
                    evaluateOverride(formula, actor.getRollData(), key);
                    const change = {
                        type: statChangeType,
                        key: path,
                        value: formula,
                        phase,
                    };
                    if (effect)
                        await effect.update({
                            'system.changes': [change],
                            disabled: false,
                        });
                    else
                        await actor.createEmbeddedDocuments('ActiveEffect', [
                            {
                                name: `Paper Sheet: ${label}`,
                                transfer: false,
                                system: { changes: [change] },
                                flags: { [MODULE_ID]: { [statFlag]: key } },
                            },
                        ]);
                },
            },
            { action: 'cancel', label: 'Cancel' },
        ],
    });
    await host._renderChild(dialog);
}
