import { crewTotals, loadTotals } from '../ship-manifest/ship-state.ts';
import { type ShipState } from '../ship-manifest/ship.types.js';
import { getWeaponGroup } from './armament-state.ts';
import {
    type ShipAction,
    type ShipCombat,
    type ShipWeapon,
    type WeaponAmmo,
} from './combat.types.js';

export const initialCombat: ShipCombat = {
    turn: 0,
    isOpen: false,
    used: [],
    windSpeed: 45,
    turningDistance: 30,
    heading: 0,
    sinceTurn: 0,
    moved: 0,
    diagonals: 0,
    turns: 0,
    moveSpeed: 0,
    weapons: [],
};

export function weaponDamage(weapon: ShipWeapon, target: string): string {
    if (weapon.payload === 'Grappling Bolt') return '0';
    if (weapon.payload === 'Incendiary Bolt') return '3d8';
    if (weapon.payload === 'Grapeshot') return '4d8';
    if (weapon.payload === 'Chain Shot')
        return target === 'Sails' ? '5d10' : '1d10';
    return weapon.kind === 'Cannon' ? '4d10' : '2d10';
}

export function weaponProfiles(weapon: ShipWeapon): WeaponAmmo[] {
    const profiles = weapon.ammunition ?? [];
    if (
        !weapon.ammoId ||
        profiles.some(({ cargoId }) => cargoId === weapon.ammoId)
    )
        return profiles;
    return [
        { cargoId: weapon.ammoId, payload: weapon.payload ?? 'Standard' },
        ...profiles,
    ];
}

export function crewCommitted(combat: ShipCombat, stationId: string): number {
    return (combat.shots ?? []).reduce(
        (count, shot) =>
            shot.stationId === stationId ? count + shot.crew : count,
        0,
    );
}

export function prepareWeaponFire(
    ship: ShipState,
    weapon: ShipWeapon,
): ShipCombat {
    const combat = getCombat(ship);
    if (!combat.isOpen) throw new Error('Start a ship turn first.');
    const group = getWeaponGroup(ship, weapon.componentId);
    if (!group?.hp) throw new Error('This weapon group is out of action.');
    if (
        combat.shots?.some(
            ({ componentId }) => componentId === weapon.componentId,
        )
    )
        throw new Error('This weapon already fired this turn.');
    const station = ship.stations.find(({ id }) => id === group.stationId);
    if (
        !station ||
        !ship.officers.some(({ stationId }) => stationId === station.id)
    )
        throw new Error('Assign an officer to the weapon station.');
    const crew = weapon.crew ?? 2;
    if (
        crewTotals(ship).isOverAssigned ||
        station.assigned - crewCommitted(combat, station.id) < crew
    )
        throw new Error(
            `The station needs ${crew} more available sailors for this weapon.`,
        );
    const action = weapon.kind === 'Cannon' ? 'cannons' : 'ballistas';
    if (!combat.used.includes(action)) return spendShipAction(ship, action);
    if (!combat.shots?.some((shot) => shot.kind === weapon.kind))
        throw new Error(
            'That firing action was already used. Start a new ship turn to fire again.',
        );
    return combat;
}

export function shipActionLimit(active: number): number {
    return active >= 18 ? 3 : active >= 9 ? 2 : active >= 3 ? 1 : 0;
}

export function getCombat(ship: ShipState): ShipCombat {
    return ship.combat ?? initialCombat;
}

export function spendShipAction(
    ship: ShipState,
    action: ShipAction,
): ShipCombat {
    const combat = getCombat(ship);
    if (!combat.isOpen) throw new Error('Start a ship turn first.');
    if (combat.used.includes(action))
        throw new Error('This action was already used this turn.');
    if (combat.used.length >= shipActionLimit(crewTotals(ship).active))
        throw new Error('No Ship Actions remain.');
    return { ...combat, used: [...combat.used, action] };
}

export function isStationReady(ship: ShipState, id: string): boolean {
    const station = ship.stations.find((row) => row.id === id);
    return (
        !!station &&
        station.assigned >= station.required &&
        !crewTotals(ship).isOverAssigned &&
        ship.officers.some((row) => row.stationId === id)
    );
}

export function combatMovement(ship: ShipState) {
    const combat = getCombat(ship);
    const load = loadTotals(ship);
    const sails = ship.components.find(({ id }) => id === 'sails');
    const penalty = load.isOverloaded
        ? Math.ceil((10 * (load.total - ship.capacityKg)) / ship.capacityKg) * 5
        : 0;
    const sailPenalty = sails
        ? Math.floor((sails.maxHp - sails.hp) / 25) * 5
        : 0;
    return {
        speed:
            !sails?.hp ||
            (ship.capacityKg > 0 && load.total >= ship.capacityKg * 1.5)
                ? 0
                : Math.max(0, combat.windSpeed - penalty - sailPenalty),
        td: combat.turningDistance + (load.isOverloaded ? 15 : 0),
        penalty,
        sailPenalty,
    };
}

export function moveShip(
    ship: ShipState,
    direction: 'straight' | 'diagonal' | 'left' | 'right',
): ShipCombat {
    const current = getCombat(ship);
    if (!current.isOpen || !current.used.includes('move'))
        throw new Error('Start Move on the current turn first.');
    const { td, speed } = combatMovement(ship);
    if (direction === 'left' || direction === 'right') {
        if (
            !ship.components.find(({ id }) => id === 'helm')?.hp ||
            !isStationReady(ship, 'helm')
        )
            throw new Error(
                'Turning needs an operational helm, sailors and an officer.',
            );
        if (current.turns >= 2 || current.sinceTurn < Math.max(15, td))
            throw new Error(
                'Turning requires enough distance and a free 45° turn.',
            );
        return {
            ...current,
            heading:
                (current.heading + (direction === 'left' ? 315 : 45)) % 360,
            turns: current.turns + 1,
            sinceTurn: 0,
        };
    }
    if (!isStationReady(ship, 'sails'))
        throw new Error('Sails need a crew and an officer.');
    const isDiagonal = direction === 'diagonal';
    const distance = isDiagonal && current.diagonals % 2 ? 30 : 15;
    if (current.moved + distance > Math.min(speed, current.moveSpeed))
        throw new Error('This step exceeds remaining movement.');
    return {
        ...current,
        moved: current.moved + distance,
        sinceTurn: current.sinceTurn + distance,
        diagonals: current.diagonals + Number(isDiagonal),
    };
}
