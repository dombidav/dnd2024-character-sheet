import { expect, it } from 'vitest';
import {
    fightFire,
    finishFire,
    getMaintenance,
    recordFloodRound,
} from '../../../src/features/maintenance/maintenance-state.ts';
import { type ShipState } from '../../../src/features/ship-manifest/ship.types.js';

it('applies the current fire level before escalation and preserves firefighting work', () => {
    const maintenance = {
        ...getMaintenance({ maintenance: null } as ShipState),
        fire: 3,
    };
    const fought = fightFire(maintenance);
    expect(fought).toMatchObject({
        fire: 3,
        fireProgress: 1,
        hasFoughtFire: true,
    });
    expect(finishFire(fought, 15, { hp: 100, dt: 15 })).toMatchObject({
        damage: 15,
        hp: 85,
        maintenance: { fire: 3, fireProgress: 1, hasFoughtFire: false },
    });
    expect(finishFire(maintenance, 14, { hp: 100, dt: 15 })).toMatchObject({
        damage: 0,
        hp: 100,
        maintenance: { fire: 4 },
    });
    expect(fightFire(fought)).toMatchObject({ fire: 0, fireProgress: 0 });
});

it('settles every open leak once per encounter round, including flooding beyond four', () => {
    const state = {
        ...getMaintenance({ maintenance: null } as ShipState),
        leaks: [
            { id: 'one', name: 'Bow' },
            { id: 'two', name: 'Hold' },
        ],
    };
    const result = recordFloodRound(state, 4, 3, 'encounter-one');
    expect(result.flooding).toBe(6);
    expect(() =>
        recordFloodRound(result.maintenance, 6, 3, 'encounter-one'),
    ).toThrow('already');
    expect(
        recordFloodRound(result.maintenance, 6, 1, 'encounter-two').flooding,
    ).toBe(8);
});
