import { type AbilityKey, type SkillKey } from '@template/dnd5e-core';
import {
    type PaperActivity,
    type PaperActor,
    type PaperField,
    type PaperItem,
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

export function getPreparedChecks(actor: PaperActor) {
    return {
        abilities: ABILITY_ROWS.map(({ key, label }) => {
            const ability = actor.system.abilities[key];
            return {
                key,
                label,
                score: ability.value,
                check: signed(ability.mod),
                save: signed(ability.save.value),
            };
        }),
        skills: SKILL_ROWS.map(({ key, label }) => ({
            key,
            label,
            modifier: signed(actor.system.skills[key].total),
        })),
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
