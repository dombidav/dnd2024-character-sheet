import { expect, it } from 'vitest';
import {
    initialCombat,
    moveShip,
    shipActionLimit,
    spendShipAction,
    weaponDamage,
} from '../../../src/features/combat/combat-state.ts';
import { type ShipState } from '../../../src/features/ship-manifest/ship.types.js';
import { type ShipWeapon } from '../../../src/features/combat/combat.types.js';

it('uses active sailor thresholds and prevents repeating a Ship Action', () => {
    expect([18, 17, 9, 8, 3, 2].map(shipActionLimit)).toEqual([
        3, 2, 2, 1, 1, 0,
    ]);
    const ship = {
        combat: { ...initialCombat, isOpen: true },
        sailors: { count: 18, incapacitated: 0 },
        stations: [],
    } as unknown as ShipState;
    ship.combat = spendShipAction(ship, 'move');
    expect(() => spendShipAction(ship, 'move')).toThrow('already used');
    expect(spendShipAction(ship, 'cannons').used).toEqual(['move', 'cannons']);
});

it('alternates diagonal step cost and measures minimum distance between turns', () => {
    const ship = {
        combat: {
            ...initialCombat,
            isOpen: true,
            used: ['move'],
            windSpeed: 60,
            moveSpeed: 60,
        },
        sailors: { count: 18, incapacitated: 0 },
        capacityKg: 20_000,
        cargo: [],
        passengers: [],
        rations: [],
        floodingLevel: 0,
        stations: [
            { id: 'sails', assigned: 6, required: 6 },
            { id: 'helm', assigned: 2, required: 2 },
        ],
        officers: [{ stationId: 'sails' }, { stationId: 'helm' }],
        components: [
            { id: 'sails', hp: 100, maxHp: 100 },
            { id: 'helm', hp: 50, maxHp: 50 },
        ],
    } as unknown as ShipState;
    ship.combat = moveShip(ship, 'diagonal');
    expect(ship.combat.moved).toBe(15);
    expect(() => moveShip(ship, 'left')).toThrow('enough distance');
    ship.combat = moveShip(ship, 'diagonal');
    expect(ship.combat.moved).toBe(45);
    expect(moveShip(ship, 'left')).toMatchObject({
        sinceTurn: 0,
        heading: 315,
        turns: 1,
    });
});

it('selects damage from the ammunition and component type', () => {
    const weapon = { kind: 'Cannon', payload: 'Chain Shot' } as ShipWeapon;
    expect(weaponDamage(weapon, 'Sails')).toBe('5d10');
    expect(weaponDamage(weapon, 'Hull')).toBe('1d10');
    expect(weaponDamage({ ...weapon, payload: 'Grapeshot' }, 'Sails')).toBe(
        '4d8',
    );
});
