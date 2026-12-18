import { type ShipState } from '../ship-manifest/ship.types.js';
import { baseCrewQuality } from '../ship-manifest/ship-state.ts';
import { type ShipMaintenance } from './maintenance.types.js';

const initialMaintenance: ShipMaintenance = {
    fire: 0,
    fireProgress: 0,
    hasFoughtFire: false,
    leaks: [],
    floodRound: 0,
    crises: [],
    hasCargoRisk: false,
    repairDay: null,
    repairedComponents: [],
    qualityEffects: [],
};
export const fireCrew = [0, 3, 5, 7, 9] as const;
export const crisisSeverity = [
    'Minor',
    'Significant',
    'Severe',
    'Critical',
] as const;

export function getMaintenance(ship: ShipState): ShipMaintenance {
    return ship.maintenance ?? initialMaintenance;
}

export function effectiveQuality(ship: ShipState, day: number): number {
    return getMaintenance(ship).qualityEffects.reduce(
        (quality, effect) =>
            effect.expiresDay === null || day < effect.expiresDay
                ? quality + effect.modifier
                : quality,
        baseCrewQuality(ship),
    );
}

export function finishFire(
    maintenance: ShipMaintenance,
    rawDamage: number,
    hull?: { hp: number; dt: number },
) {
    const hp =
        hull && rawDamage >= hull.dt
            ? Math.max(0, hull.hp - rawDamage)
            : hull?.hp;
    return {
        maintenance: {
            ...maintenance,
            fire:
                maintenance.fire && !maintenance.hasFoughtFire
                    ? Math.min(4, maintenance.fire + 1)
                    : maintenance.fire,
            hasFoughtFire: false,
        },
        hp,
        damage: hull && hp !== undefined ? hull.hp - hp : 0,
    };
}

export function fightFire(maintenance: ShipMaintenance): ShipMaintenance {
    const fireProgress = maintenance.fireProgress + 1;
    const isOut = fireProgress >= (maintenance.fire >= 3 ? 2 : 1);
    return {
        ...maintenance,
        fire: isOut ? 0 : maintenance.fire,
        fireProgress: isOut ? 0 : fireProgress,
        hasFoughtFire: true,
    };
}

export function recordFloodRound(
    maintenance: ShipMaintenance,
    flooding: number,
    round: number,
    encounterId: string,
) {
    if (
        round <= 0 ||
        (encounterId === maintenance.floodEncounterId &&
            round <= maintenance.floodRound)
    )
        throw new Error('That combat round was already recorded.');
    return {
        maintenance: {
            ...maintenance,
            floodRound: round,
            floodEncounterId: encounterId,
        },
        flooding: flooding + maintenance.leaks.length,
    };
}
