import { describe, expect, it } from 'vitest';
import {
    type PaperInventoryItem,
    type PaperReadySlot,
} from '../../../src/features/paper-sheet/paper-sheet-inventory.types.js';
import {
    checkReadySlots,
    getContainerKind,
    getReadySlot,
} from '../../../src/features/paper-sheet/paper-sheet-loadout.ts';

function item(
    type: string,
    name: string,
    system: PaperInventoryItem['system'],
    originalName?: string,
) {
    return {
        type,
        name,
        system,
        getFlag: () => originalName,
    } as unknown as PaperInventoryItem;
}

describe('Paper loadout', () => {
    it('resolves weapons by native base item and properties and treats a shield as one-handed', () => {
        expect(
            getReadySlot(
                item('weapon', 'Silver Fang', { type: { baseItem: 'dagger' } }),
            ),
        ).toBe('small');
        expect(
            getReadySlot(
                item('weapon', 'Old Axe', { properties: new Set(['two']) }),
            ),
        ).toBe('large');
        expect(
            getReadySlot(
                item('weapon', 'Old Blade', { properties: new Set(['ver']) }),
            ),
        ).toBe('large');
        expect(
            getReadySlot(
                item('equipment', 'Ward', { type: { value: 'shield' } }),
            ),
        ).toBe('one-handed');
    });

    it('retains container identity after Paper renames and uses generic quick-use for unclassified items', () => {
        expect(
            getContainerKind(
                item('container', 'Astral Pocket', {}, 'Bag of Holding'),
            ),
        ).toBe('holding');
        expect(
            getReadySlot(item('container', 'Reagents', {}, 'Component Pouch')),
        ).toBe('pouch');
        expect(getReadySlot(item('equipment', 'Arcane Crystal', {}))).toBe(
            'quick-use',
        );
        expect(
            getReadySlot(
                item('consumable', 'Arrows', { type: { value: 'ammo' } }),
            ),
        ).toBeUndefined();
        expect(
            getReadySlot(item('loot', 'Leather Quiver', {})),
        ).toBeUndefined();
    });

    it('lets overflow daggers switch between free quick-use and one-handed places', () => {
        const counts = new Map<PaperReadySlot, number>([
            ['small', 2],
            ['quick-use', 5],
            ['one-handed', 1],
        ]);
        expect(checkReadySlots(counts, 'small', 2)).toBeUndefined();
        expect(checkReadySlots(counts, 'small', 3)).toContain(
            'All compatible slots are full',
        );
        counts.set('small', 3);
        expect(checkReadySlots(counts, 'one-handed', 1)).toBeUndefined();
        counts.set('quick-use', 6);
        expect(checkReadySlots(counts, 'one-handed', 1)).toContain(
            'All compatible slots are full',
        );
    });

    it('limits actual item quantities and lets legacy loadouts change unrelated slots', () => {
        const counts = new Map<PaperReadySlot, number>([
            ['large', 2],
            ['quick-use', 5],
        ]);
        expect(checkReadySlots(counts, 'quick-use', 1)).toBeUndefined();
        expect(checkReadySlots(counts, 'quick-use', 2)).toBe(
            'You can ready at most 6 quick-use items.',
        );
        expect(checkReadySlots(counts, 'large', 1)).toContain(
            'two-handed or Versatile weapon',
        );
    });
});
