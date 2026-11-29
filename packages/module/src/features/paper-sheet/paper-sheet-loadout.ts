import { MODULE_ID } from '../../module-id.ts';
import {
    type PaperContainerKind,
    type PaperInventoryItem,
    type PaperReadySlot,
} from './paper-sheet-inventory.types.js';

const limits = [
    ['large', 1, 'two-handed or Versatile weapon'],
    ['one-handed', 2, 'one-handed items, including a shield'],
    ['quick-use', 6, 'quick-use items'],
    ['armor', 1, 'suit of armor'],
    ['clothes', 1, 'set of clothes'],
    ['belt', 1, 'belt'],
    ['helmet', 1, 'helmet'],
    ['boots', 1, 'pair of boots'],
    ['ring', 2, 'rings'],
    ['cloak', 1, 'cloak'],
    ['neck', 1, 'necklace or amulet'],
    ['gloves', 1, 'pair of gloves'],
    ['bracers', 1, 'pair of bracers'],
    ['backpack', 1, 'backpack'],
    ['pouch', 2, 'pouches, including Component Pouches'],
] as const satisfies ReadonlyArray<readonly [PaperReadySlot, number, string]>;

function classificationName(item: PaperInventoryItem) {
    const original: unknown = item.getFlag(MODULE_ID, 'containerOriginalName');
    return [
        item.identifier,
        typeof original === 'string' ? original : item.name,
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .replace(/[-_]/g, ' ');
}

export function getContainerKind(
    item: PaperInventoryItem,
): PaperContainerKind | undefined {
    if (item.type !== 'container') return;
    const name = classificationName(item);
    if (/\bbag of holding\b/.test(name)) return 'holding';
    if (/\bbackpack\b/.test(name)) return 'backpack';
    if (/\bpouch\b/.test(name)) return 'pouch';
}

export function isShield(item: PaperInventoryItem): boolean {
    return item.type === 'equipment' && item.system.type?.value === 'shield';
}

export function getReadySlot(
    item: PaperInventoryItem,
): PaperReadySlot | undefined {
    const { type, properties } = item.system;
    if (item.type === 'weapon') {
        if (type?.value === 'natural') return;
        const base = type?.baseItem ?? item.identifier;
        if (
            base === 'dagger' ||
            base === 'handaxe' ||
            /\b(dagger|hand ?axe)\b/.test(classificationName(item))
        )
            return 'small';
        return properties?.has('two') || properties?.has('ver')
            ? 'large'
            : 'one-handed';
    }
    if (isShield(item)) return 'one-handed';
    const name = classificationName(item);
    if (
        (item.type === 'consumable' && type?.value === 'ammo') ||
        /\bquiver\b/.test(name)
    )
        return;
    const container = getContainerKind(item);
    if (container === 'holding') return;
    if (container) return container;
    if (item.type === 'equipment') {
        if (
            type?.value === 'light' ||
            type?.value === 'medium' ||
            type?.value === 'heavy'
        )
            return 'armor';
        if (type?.value === 'ring') return 'ring';
        if (/\b(belt|sash)\b/.test(name)) return 'belt';
        if (/\b(helmet|helm|headband|circlet)\b/.test(name)) return 'helmet';
        if (/\b(boots|shoes|sandals)\b/.test(name)) return 'boots';
        if (/\b(cloak|cape)\b/.test(name)) return 'cloak';
        if (/\b(necklace|amulet|periapt|pendant)\b/.test(name)) return 'neck';
        if (/\b(gloves|gauntlets)\b/.test(name)) return 'gloves';
        if (/\b(bracers|vambraces)\b/.test(name)) return 'bracers';
        if (
            type?.value === 'clothing' ||
            /\b(clothes|clothing|robe|vestments)\b/.test(name)
        )
            return 'clothes';
    }
    return 'quick-use';
}

export function checkReadySlots(
    counts: ReadonlyMap<PaperReadySlot, number>,
    slot: PaperReadySlot,
    quantity: number,
) {
    const count = (key: PaperReadySlot) => counts.get(key) ?? 0;
    const next = (key: PaperReadySlot) =>
        count(key) + (key === slot ? quantity : 0);
    for (const [key, limit, label] of limits)
        if (next(key) > limit && next(key) > count(key))
            return `You can ready at most ${limit} ${label}.`;
    // Mandatory loadout categories keep their places. Small weapons use what is left in order.
    const overflow = (small: number, quick: number, hands: number) =>
        Math.max(
            0,
            small - 2 - Math.max(0, 6 - quick) - Math.max(0, 2 - hands),
        );
    const previous = overflow(
        count('small'),
        count('quick-use'),
        count('one-handed'),
    );
    if (
        overflow(next('small'), next('quick-use'), next('one-handed')) >
        previous
    )
        return 'Daggers and handaxes use the 2 dagger slots first, then quick-use slots, then one-handed slots. All compatible slots are full.';
}
