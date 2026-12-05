import { type Voyage, type VoyagePlan } from './voyage.types.js';

const paceRules = {
    Careful: [1.25, -1],
    Normal: [1, 0],
    Fast: [0.9, 1],
} as const;
const routeDc = { Normal: 16, Dangerous: 20, Extreme: 24 } as const;

export function voyageEstimate(plan: VoyagePlan) {
    const distance = (plan.legs ?? []).reduce(
        (total, leg) => total + leg.distance,
        plan.distance,
    );
    const normal = (distance / plan.speed) * plan.multiplier;
    const [time, checks] = paceRules[plan.pace];
    const baseChecks = Math.min(5, Math.max(1, Math.ceil(normal / 7) + checks));
    return {
        distance,
        normal,
        days: normal * time,
        baseChecks,
        checks: plan.checkOverride || baseChecks,
        baseDc: routeDc[plan.danger],
    };
}

export function seaCondition(die: number) {
    if (die <= 4) return { label: 'Favorable', modifier: -4 };
    if (die <= 14) return { label: 'Normal', modifier: 0 };
    if (die <= 18) return { label: 'Unfavorable', modifier: 4 };
    return { label: 'Severe', modifier: 8 };
}

export function seaDueAt(voyage: Voyage, secondsPerDay: number) {
    if (!voyage.sea || voyage.startedAt === null) return null;
    return (
        Math.max(voyage.startedAt, voyage.sea.rolledAt) +
        voyage.plan.seaInterval * secondsPerDay
    );
}

export function navigationResult(
    die: number,
    survival: number,
    quality: number,
    bonus: number,
    dc: number,
) {
    const contribution = Math.floor((quality + bonus) / 2);
    const total = die + survival + contribution;
    const margin = total - dc;
    const outcome =
        margin >= 10
            ? 'Excellent Navigation'
            : margin >= 0
              ? 'Safe Passage'
              : margin >= -4
                ? 'Minor Hazard'
                : margin >= -9
                  ? 'Moderate Hazard'
                  : margin >= -14
                    ? 'Serious Hazard'
                    : 'Critical Hazard';
    return {
        die,
        survival,
        quality,
        bonus,
        contribution,
        total,
        dc,
        margin,
        outcome,
        consequence: null,
    };
}
