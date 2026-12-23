import { expect, it } from 'vitest';
import {
    initialCombat,
    moveShip,
    shipActionLimit,
    spendShipAction,
    weaponDamage,
    prepareWeaponFire,
    weaponProfiles,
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

it('allows two independent cannon shots with four assigned sailors and charges once', () => {
    const makeWeapon = (componentId: string): ShipWeapon => ({
        componentId,
        stationId: 'old-station',
        kind: 'Cannon',
        crew: 2,
        ammoId: 'rounds',
        position: '',
        arc: '',
        attack: 4,
        normalRange: 300,
        longRange: 1200,
    });
    const ship = {
        combat: { ...initialCombat, isOpen: true },
        sailors: { count: 6, incapacitated: 0 },
        stations: [{ id: 'battery', assigned: 4, required: 8 }],
        officers: [{ stationId: 'battery' }],
        components: [
            {
                id: 'group-a',
                armamentType: 'group',
                stationId: 'battery',
                hp: 20,
            },
            {
                id: 'group-b',
                armamentType: 'group',
                stationId: 'battery',
                hp: 20,
            },
            { id: 'a', armamentType: 'weapon', groupId: 'group-a', hp: 0 },
            { id: 'b', armamentType: 'weapon', groupId: 'group-b', hp: 0 },
            { id: 'c', armamentType: 'weapon', groupId: 'group-b', hp: 0 },
        ],
    } as unknown as ShipState;
    const a = makeWeapon('a');
    const b = makeWeapon('b');
    expect(weaponProfiles(a)).toEqual([
        { cargoId: 'rounds', payload: 'Standard' },
    ]);
    ship.combat = {
        ...prepareWeaponFire(ship, a),
        shots: [
            { componentId: 'a', stationId: 'battery', crew: 2, kind: 'Cannon' },
        ],
    } as ShipState['combat'];
    expect(() => prepareWeaponFire(ship, a)).toThrow('already fired');
    expect(prepareWeaponFire(ship, b).used).toEqual(['cannons']);
    ship.combat = {
        ...prepareWeaponFire(ship, b),
        shots: [
            ...ship.combat!.shots!,
            { componentId: 'b', stationId: 'battery', crew: 2, kind: 'Cannon' },
        ],
    } as ShipState['combat'];
    expect(() => prepareWeaponFire(ship, makeWeapon('c'))).toThrow(
        'available sailors',
    );
    ship.components[1]!.hp = 0;
    expect(() => prepareWeaponFire(ship, makeWeapon('c'))).toThrow(
        'group is out of action',
    );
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
