import { type AbilityKey, type SkillKey } from '@template/dnd5e-core';
import {
    type PaperActivity,
    type PaperActivityLabel,
    type PaperActor,
    type PaperField,
    type PaperItem,
    type PaperSkillRow,
} from './paper-sheet.types.js';

export const ABILITIES = {
    str: 'Strength',
    dex: 'Dexterity',
    con: 'Constitution',
    int: 'Intelligence',
    wis: 'Wisdom',
    cha: 'Charisma',
} satisfies Record<AbilityKey, string>;

export const SKILLS = {
    acr: 'Acrobatics',
    ani: 'Animal Handling',
    arc: 'Arcana',
    ath: 'Athletics',
    dec: 'Deception',
    his: 'History',
    ins: 'Insight',
    itm: 'Intimidation',
    inv: 'Investigation',
    med: 'Medicine',
    nat: 'Nature',
    prc: 'Perception',
    prf: 'Performance',
    per: 'Persuasion',
    rel: 'Religion',
    slt: 'Sleight of Hand',
    ste: 'Stealth',
    sur: 'Survival',
} satisfies Record<SkillKey, string>;

export const FIELD_PATHS = {
    name: 'name',
    hp: 'system.attributes.hp.value',
    tempHp: 'system.attributes.hp.temp',
} satisfies Record<PaperField, string>;

export const VIEWS = {
    character: 'Character',
    spells: 'Spells',
    inventory: 'Inventory',
    details: 'Details',
};

const ABILITY_ROWS = (Object.keys(ABILITIES) as AbilityKey[]).map((key) => ({
    key,
    label: ABILITIES[key],
}));
const SKILL_ROWS = (Object.keys(SKILLS) as SkillKey[]).map((key) => ({
    key,
    label: SKILLS[key],
}));

export function hasKey<T extends object>(
    object: T,
    key: string | undefined,
): key is Extract<keyof T, string> {
    return key !== undefined && Object.hasOwn(object, key);
}

export function getPreparedChecks(actor: PaperActor, isEditing: boolean) {
    const skills = new Map<AbilityKey, PaperSkillRow[]>();
    for (const { key, label } of SKILL_ROWS) {
        const { ability, value, total } = actor.system.skills[key];
        const row = {
            key,
            label,
            modifier: signed(total),
            isProficient: value >= 1,
        };
        const group = skills.get(ability);
        if (group) group.push(row);
        else skills.set(ability, [row]);
    }
    const abilities = ABILITY_ROWS.map(({ key, label }) => {
        const ability = actor.system.abilities[key];
        return {
            key,
            label,
            score: ability.value,
            sourceScore: isEditing ? getAbilityScore(actor, key) : undefined,
            check: signed(ability.mod),
            save: signed(ability.save.value),
            isSaveProficient: ability.proficient >= 1,
            skills: skills.get(key),
        };
    });
    return [abilities.slice(0, 3), abilities.slice(3)];
}

export function getAbilityScore(actor: PaperActor, key: AbilityKey): number {
    const value: unknown = foundry.utils.getProperty(
        actor._source,
        `system.abilities.${key}.value`,
    );
    return typeof value === 'number'
        ? value
        : actor.system.abilities[key].value;
}

export function parseHitPoints(
    raw: string,
    current: number,
    max: number,
): number | undefined {
    const input = raw.trim().replace(/^−/, '-');
    if (!/^[+-]?[0-9]+$/.test(input)) return;
    const amount = Number(input);
    if (!Number.isSafeInteger(amount)) return;
    const next =
        input.startsWith('+') || input.startsWith('-')
            ? current + amount
            : amount;
    return Math.max(0, Math.min(max, next));
}

export function getCharacterIdentity(actor: PaperActor) {
    const {
        itemTypes,
        system: { details },
    } = actor;
    return {
        classes: itemTypes.class
            ?.map((item) => item.name)
            .filter(Boolean)
            .join(' / '),
        subclasses: itemTypes.subclass
            ?.map((item) => item.name)
            .filter(Boolean)
            .join(' / '),
        species: details.race?.name ?? itemTypes.race?.[0]?.name,
        background: details.background?.name ?? itemTypes.background?.[0]?.name,
    };
}

export function signed(value: number): string {
    return value >= 0 ? `+${value}` : String(value);
}

export function isPaperItem(item: object): item is PaperItem {
    return (
        'system' in item &&
        'use' in item &&
        typeof item.use === 'function' &&
        'displayCard' in item &&
        typeof item.displayCard === 'function'
    );
}

export function canUseItem(item: PaperItem): boolean {
    return (
        item.system.activities?.some(
            (activity: PaperActivity) => activity.canUse,
        ) ?? false
    );
}

export function getSpellPreparation(item: PaperItem): string {
    const { level, prepared, canPrepare } = item.system;
    if (!level) return 'Cantrip';
    if (prepared === 2) return 'Always prepared';
    if (!canPrepare) return 'Preparation not required';
    return prepared === 1 ? 'Prepared' : 'Unprepared';
}

export function canToggleSpellPreparation(
    item: PaperItem,
    isLinked: boolean,
): boolean {
    const { level, canPrepare, prepared } = item.system;
    return (
        !!level &&
        canPrepare === true &&
        (prepared === 0 || prepared === 1) &&
        !item.hasRecharge &&
        !isLinked
    );
}

export function getPreparationPools(actor: PaperActor) {
    return Object.values(actor.spellcastingClasses ?? {}).flatMap((item) => {
        const { preparation, progression } = item.spellcasting;
        if (!preparation || (!preparation.value && preparation.max === null))
            return [];
        const name =
            item.system.spellcasting.progression === progression
                ? item.name
                : item.subclass?.name;
        return [
            {
                name: name ?? item.name,
                ...preparation,
                hasLimit: preparation.max !== null,
            },
        ];
    });
}

export function isCombatItem(type: string, item: PaperItem): boolean {
    return (
        (type === 'weapon' && item.system.equipped === true) ||
        (type === 'spell' && item.system.level === 0)
    );
}

export function getActivityLabels(item: PaperItem): PaperActivityLabel[] {
    const rows: PaperActivityLabel[] = [];
    for (const activity of item.system.activities?.contents ?? []) {
        if (activity.isHidden || !activity.labels) continue;
        const attack = activity.labels.toHit;
        const damage = activity.labels.damages
            ?.map((part) => part.label || part.formula)
            .filter(Boolean)
            .join(' + ');
        if (attack || damage)
            rows.push({ name: activity.name, attack, damage: damage ?? '' });
    }
    if (rows.length === 1) delete rows[0]?.name;
    return rows;
}

export function formatPreviewText(text: string): string {
    return text
        .replace(
            /@([a-z]+)\[((?:[^[\]]|\[[^\]]*\])*)\](?:\{([^}]+)\})?/gi,
            (_match, type: string, reference: string, label?: string) => {
                if (label) return label;
                if (/^(?:uuid|compendium|embed)$/i.test(type)) return '';
                const [name, , display] = reference.split('|');
                return display || name || '';
            },
        )
        .replace(
            /&reference\[(?:\w+=)?([^\]]+)\](?:\{([^}]+)\})?/gi,
            (_match, reference: string, label?: string) => label || reference,
        )
        .replace(
            /\[\[([^\]]+)\]\](?:\{([^}]+)\})?/g,
            (_match, formula: string, label?: string) =>
                label ||
                formula.replace(/^\/\w+\s+/, '').replace(/\s+\w+=.*$/, ''),
        )
        .replace(/\s+/g, ' ')
        .trim();
}

export function getItemPreview(
    item: PaperItem,
    isGM: boolean,
    cache: WeakMap<PaperItem, { source: string; text: string }>,
): string {
    const { description } = item.system;
    const source =
        (item.system.identified === false && !isGM
            ? description?.unidentified
            : description?.value) ?? '';
    if (!source) return '';
    const cached = cache.get(item);
    if (cached?.source === source) return cached.text;
    // Inert markup prevents previews from loading embedded assets or displaying GM-only sections.
    const template = document.createElement('template');
    template.innerHTML = source.replace(
        /<(?:br\b[^>]*|\/(?:p|div|li|h[1-6]|tr))>/gi,
        '$& ',
    );
    for (const node of template.content.querySelectorAll(
        '.secret, script, style, template',
    ))
        node.remove();
    const text = foundry.applications.ux.TextEditor.implementation.truncateText(
        formatPreviewText(template.content.textContent ?? ''),
        { maxLength: 150, splitWords: true },
    );
    cache.set(item, { source, text });
    return text;
}

export function getFieldValue(actor: PaperActor, field: PaperField): string {
    if (field === 'name') return actor.name ?? '';
    const hp = actor.system.attributes.hp;
    return String(field === 'hp' ? hp.value : hp.temp);
}

export function parseFieldValue(
    field: PaperField,
    raw: string,
): string | number | undefined {
    const value = raw.trim();
    if (!value) return;
    if (field === 'name') return value;
    const number = Number(value);
    if (Number.isSafeInteger(number) && number >= 0) return number;
}
