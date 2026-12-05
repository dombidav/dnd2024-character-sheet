import { expect, it } from 'vitest';
import {
    navigationResult,
    seaCondition,
    seaDueAt,
    voyageEstimate,
} from '../../../src/features/voyage/voyage-state.ts';
import {
    type Voyage,
    type VoyagePlan,
} from '../../../src/features/voyage/voyage.types.js';

const plan: VoyagePlan = {
    origin: 'Port',
    destination: 'Island',
    distance: 200,
    speed: 20,
    multiplier: 1,
    pace: 'Normal',
    danger: 'Dangerous',
    dcAdjustment: 0,
    checkOverride: 0,
    seaInterval: 5,
    navigatorId: '',
    survival: 5,
    bonus: 1,
    description: '',
};

it('derives check count from normal travel time and applies pace independently', () => {
    expect(voyageEstimate({ ...plan, pace: 'Careful' })).toMatchObject({
        normal: 10,
        days: 12.5,
        checks: 1,
    });
    expect(voyageEstimate({ ...plan, pace: 'Fast' })).toMatchObject({
        days: 9,
        checks: 3,
    });
    expect(
        voyageEstimate({ ...plan, multiplier: 0.9, checkOverride: 5 }),
    ).toMatchObject({ normal: 9, baseChecks: 2, checks: 5 });
});

it.each([
    [1, -4],
    [4, -4],
    [5, 0],
    [14, 0],
    [15, 4],
    [18, 4],
    [19, 8],
    [20, 8],
])('maps Sea Roll %i to DC modifier %i', (die, modifier) => {
    expect(seaCondition(die).modifier).toBe(modifier);
});

it('starts the first Sea Roll interval at departure and retains it across navigation checks', () => {
    const voyage: Voyage = {
        plan,
        phase: 'active',
        startedAt: 200,
        endedAt: null,
        sea: { die: 16, rolledAt: 100 },
        checks: [],
        isCheckRequested: false,
        delay: 0,
    };
    expect(seaDueAt(voyage, 20)).toBe(300);
    voyage.checks.push(navigationResult(12, 5, 4, 1, 24));
    expect(seaDueAt(voyage, 20)).toBe(300);
    voyage.sea = { die: 3, rolledAt: 310 };
    expect(seaDueAt(voyage, 20)).toBe(410);
});

it('applies signed crew and other bonuses before flooring and classifies hazard thresholds', () => {
    expect(navigationResult(12, 5, 4, 1, 24)).toMatchObject({
        total: 19,
        margin: -5,
        outcome: 'Moderate Hazard',
    });
    expect(navigationResult(12, 5, -3, 0, 15)).toMatchObject({
        contribution: -2,
        total: 15,
        outcome: 'Safe Passage',
    });
    expect(navigationResult(10, 0, 0, 0, 25).outcome).toBe('Critical Hazard');
});
