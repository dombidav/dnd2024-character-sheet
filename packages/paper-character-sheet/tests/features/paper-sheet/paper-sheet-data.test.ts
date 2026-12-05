import { describe, expect, it } from 'vitest';
import {
    canToggleSpellPreparation,
    formatPreviewText,
    getActivityLabels,
    getSpellPreparation,
    isCombatItem,
    parseHitPoints,
} from '../../../src/features/paper-sheet/paper-sheet-data.js';

describe('parseHitPoints', () => {
    it.each([
        ['-12', 28],
        ['+8', 48],
        ['  −4 ', 36],
        ['30', 30],
        ['0', 0],
        ['-80', 0],
        ['+25', 58],
        ['80', 58],
    ])('applies %s against the current and maximum HP', (input, expected) => {
        expect(parseHitPoints(input, 40, 58)).toBe(expected);
    });

    it.each(['', '+', '--4', '2.5', '1e2', '9007199254740993'])(
        'rejects invalid HP input %j',
        (input) => {
            expect(parseHitPoints(input, 40, 58)).toBeUndefined();
        },
    );
});

const itemActions = { use: async () => {}, displayCard: async () => {} };

describe('item summaries', () => {
    it('offers preparation changes only for manual leveled preparations', () => {
        const spell = {
            ...itemActions,
            system: { level: 1, prepared: 0, canPrepare: true },
        };
        expect(canToggleSpellPreparation(spell, false)).toBe(true);
        expect(canToggleSpellPreparation(spell, true)).toBe(false);
        expect(
            canToggleSpellPreparation({ ...spell, hasRecharge: true }, false),
        ).toBe(false);
        expect(
            canToggleSpellPreparation(
                { ...spell, system: { ...spell.system, prepared: 2 } },
                false,
            ),
        ).toBe(false);
        expect(
            canToggleSpellPreparation(
                { ...spell, system: { ...spell.system, level: 0 } },
                false,
            ),
        ).toBe(false);
    });
    it('includes equipped weapons and cantrips in combat', () => {
        expect(
            isCombatItem('weapon', {
                ...itemActions,
                system: { equipped: true },
            }),
        ).toBe(true);
        expect(
            isCombatItem('weapon', {
                ...itemActions,
                system: { equipped: false },
            }),
        ).toBe(false);
        expect(
            isCombatItem('spell', { ...itemActions, system: { level: 0 } }),
        ).toBe(true);
        expect(
            isCombatItem('spell', { ...itemActions, system: { level: 1 } }),
        ).toBe(false);
    });
    it('uses text labels for D&D and Foundry references in excerpts', () => {
        expect(
            formatPreviewText(
                'Area: @variantrule[Sphere [Area of Effect]|XPHB|Sphere]. [[/damage 1d8 type=acid]], then &Reference[condition=Charmed] by @UUID[Item.x]{the item}.',
            ),
        ).toBe('Area: Sphere. 1d8, then Charmed by the item.');
    });
    it.each([
        [0, 1, true, 'Cantrip'],
        [1, 0, true, 'Unprepared'],
        [1, 1, true, 'Prepared'],
        [1, 2, false, 'Always prepared'],
        [1, 0, false, 'Preparation not required'],
    ])(
        'shows the status for level %s and preparation %s',
        (level, prepared, canPrepare, expected) => {
            expect(
                getSpellPreparation({
                    ...itemActions,
                    system: { level, prepared, canPrepare },
                }),
            ).toBe(expected);
        },
    );

    it('preserves prepared damage and attack formulas for visible activities', () => {
        const contents = [
            {
                name: 'Strike',
                canUse: true,
                isHidden: false,
                labels: {
                    toHit: '+4',
                    damages: [{ label: '1d4 + 2 piercing' }],
                },
            },
            {
                name: 'Hidden',
                canUse: true,
                isHidden: true,
                labels: { toHit: '+9' },
            },
        ];
        const activities = { contents, some: contents.some.bind(contents) };
        expect(
            getActivityLabels({ ...itemActions, system: { activities } }),
        ).toEqual([{ attack: '+4', damage: '1d4 + 2 piercing' }]);
    });
});
