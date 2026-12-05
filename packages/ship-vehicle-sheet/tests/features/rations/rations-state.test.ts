import { describe, expect, it } from 'vitest';
import {
    applyRationMeals,
    getRationsContext,
    planRationMeals,
} from '../../../src/features/rations/rations-state.ts';
import { type RationBatch } from '../../../src/features/rations/rations.types.js';

function batch(
    id: string,
    portions: number,
    stockedDay: number,
    expiresDay: number | null,
): RationBatch {
    return {
        id,
        name: id,
        portions,
        stockedDay,
        expiresDay,
        kgPerPortion: 0.5,
        costGp: 0,
    };
}

describe('ration settlement', () => {
    it('settles two days at the crew and passenger headcount and will not serve a settled interval again', () => {
        const stock = [batch('hardtack', 100, 10, null)];
        const meals = planRationMeals(stock, 10, 12, 31);
        expect(meals).toMatchObject({
            days: 2,
            needed: 62,
            eaten: 62,
            missing: 0,
            removedKg: 31,
        });
        const remaining = applyRationMeals(stock, meals.usage);
        expect(remaining[0]?.portions).toBe(38);
        expect(planRationMeals(remaining, 12, 12, 31).usage).toEqual([]);
        expect(stock[0]?.portions).toBe(100);
    });

    it('serves the soonest expiry first and preserves expired portions as physical stock', () => {
        const stock = [
            batch('hardtack', 2, 10, null),
            batch('fish', 4, 10, 11),
        ];
        const meals = planRationMeals(stock, 10, 12, 3);
        expect(meals).toMatchObject({ eaten: 5, missing: 1, removedKg: 2.5 });
        expect(
            meals.usage.map(({ batch, portions }) => [batch.id, portions]),
        ).toEqual([
            ['fish', 3],
            ['hardtack', 2],
        ]);
        expect(applyRationMeals(stock, meals.usage)).toEqual([
            batch('fish', 1, 10, 11),
        ]);
    });

    it('does not feed earlier days with later purchases and handles a long jump with little stock', () => {
        const meals = planRationMeals(
            [batch('fish', 10, 12, 13)],
            10,
            1_000_010,
            3,
        );
        expect(meals).toMatchObject({
            eaten: 3,
            missing: 2_999_997,
            removedKg: 1.5,
        });
    });

    it('forecasts loaded portions after pending meals and accounts for expiration', () => {
        const stock = [
            batch('fish', 20, 10, 12),
            batch('hardtack', 5, 10, null),
        ];
        const view = getRationsContext(stock, 11, 10, 5, 3);
        expect(view).toMatchObject({
            pendingDays: 1,
            edible: 25,
            coverage: 5,
            forecast: { needed: 15, eaten: 10, missing: 5 },
        });
        const rewound = getRationsContext(stock, 9, 10, 5, 3);
        expect(rewound).toMatchObject({
            isRewound: true,
            pendingDays: 0,
            edible: 0,
        });
    });
});
