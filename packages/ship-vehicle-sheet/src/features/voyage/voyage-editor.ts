import { AbilityUtils, ActorUtils } from '@template/dnd5e-core';
import { effectiveQuality } from '../maintenance/maintenance-state.ts';
import { getRationDay } from '../rations/rations-state.ts';
import {
    ask,
    decimal,
    field,
    integer,
    quantityAt,
    text,
} from '../ship-manifest/ship-editor.ts';
import { getShipState } from '../ship-manifest/ship-model.ts';
import { loadScopes, validateLoad } from '../ship-manifest/ship-state.ts';
import {
    type ShipApplication,
    type ShipChange,
} from '../ship-manifest/ship.types.js';
import {
    navigationResult,
    seaCondition,
    seaDueAt,
    voyageEstimate,
} from './voyage-state.ts';
import {
    type RouteDanger,
    type Voyage,
    type VoyagePace,
    type VoyagePlan,
} from './voyage.types.js';

const paces: VoyagePace[] = ['Careful', 'Normal', 'Fast'];
const dangers: RouteDanger[] = ['Normal', 'Dangerous', 'Extreme'];

export function canNavigate(voyage: Voyage): boolean {
    if (game.user.isGM) return true;
    return (
        !!voyage.plan.navigatorId &&
        !!game.actors.get(voyage.plan.navigatorId)?.isOwner
    );
}

function voyageChange(
    voyage: Voyage,
    summary: string,
    detail: string,
    isGmOnly = true,
): ShipChange {
    return {
        scope: 'voyage',
        watched: ['voyage', 'ship', 'maintenance', 'crew'],
        summary,
        detail,
        isGmOnly,
        update: { 'system.voyage': voyage },
    };
}

async function editPlan(
    actor: foundry.documents.Actor,
    host: ShipApplication,
    draft: Voyage | null,
) {
    const plan = draft?.plan;
    const navigators = [{ value: '', label: 'GM handles navigation' }];
    const linked = new Set<string>();
    for (const officer of getShipState(actor).officers) {
        if (!officer.actorId || linked.has(officer.actorId)) continue;
        const navigator = game.actors.get(officer.actorId);
        if (!navigator) continue;
        linked.add(officer.actorId);
        navigators.push({
            value: officer.actorId,
            label: navigator.name ?? officer.name,
        });
    }
    if (plan?.navigatorId && !linked.has(plan.navigatorId))
        navigators.push({
            value: plan.navigatorId,
            label: 'Previously linked navigator',
        });
    const options = (values: readonly string[]) =>
        values.map((value) => ({ value, label: value }));
    const places = [
        ...new Set(
            [...game.scenes].flatMap((scene) =>
                scene.name ? [scene.name] : [],
            ),
        ),
    ].sort();
    const fields = [
        field('origin', 'Departure', plan?.origin ?? actor.name ?? '', {
            isRequired: true,
            suggestions: places,
        }),
        field('destination', 'Destination', plan?.destination ?? '', {
            isRequired: true,
            suggestions: places,
        }),
        decimal('distance', 'Final leg distance (km)', plan?.distance ?? 0),
        field(
            'legs',
            'Intermediate legs (location | km, one per line)',
            plan?.legs
                ?.map((leg) => `${leg.name} | ${leg.distance}`)
                .join('\n') ?? '',
            { kind: 'textarea' },
        ),
        decimal('speed', 'Cruising speed (km/day)', plan?.speed ?? 0),
        decimal('multiplier', 'Ship time multiplier', plan?.multiplier ?? 1),
        field('pace', 'Pace', plan?.pace ?? 'Normal', {
            kind: 'select',
            choices: options(paces),
        }),
        field('danger', 'Danger', plan?.danger ?? 'Normal', {
            kind: 'select',
            choices: options(dangers),
        }),
        integer(
            'dcAdjustment',
            'GM DC adjustment',
            plan?.dcAdjustment ?? 0,
            -100,
            100,
        ),
        integer(
            'checkOverride',
            'Override check count (0 for default)',
            plan?.checkOverride ?? 0,
            0,
            5,
        ),
        integer(
            'seaInterval',
            'Sea Roll interval (days)',
            plan?.seaInterval ?? 5,
            1,
            365,
        ),
        field('navigatorId', 'Navigator', plan?.navigatorId ?? '', {
            kind: 'select',
            choices: navigators,
        }),
        integer(
            'survival',
            'Fallback Survival modifier',
            plan?.survival ?? 0,
            -100,
            100,
        ),
        integer(
            'bonus',
            'Other navigation modifiers',
            plan?.bonus ?? 0,
            -100,
            100,
        ),
        field('description', 'Shared route notes', plan?.description ?? ''),
    ];
    const data = await ask(host, 'Voyage plan', fields);
    if (!data) return null;
    const pace = paces.find((value) => value === text(data, 'pace'));
    const danger = dangers.find((value) => value === text(data, 'danger'));
    if (!pace || !danger) return null;
    const numeric = (name: string) => quantityAt(data, fields, name);
    const legs = text(data, 'legs')
        .split('\n')
        .filter((line) => line.trim())
        .map((line) => {
            const [label, km, ...extra] = line.split('|');
            const name = label?.trim();
            const distance = Number(km);
            if (
                !name ||
                extra.length ||
                !Number.isFinite(distance) ||
                distance <= 0
            )
                throw new Error(
                    'Each intermediate leg needs a location and positive distance separated by |.',
                );
            return { name, distance };
        });
    const next: VoyagePlan = {
        origin: text(data, 'origin', true),
        destination: text(data, 'destination', true),
        distance: numeric('distance'),
        speed: numeric('speed'),
        multiplier: numeric('multiplier'),
        pace,
        danger,
        dcAdjustment: numeric('dcAdjustment'),
        checkOverride: numeric('checkOverride'),
        seaInterval: numeric('seaInterval'),
        navigatorId: text(data, 'navigatorId'),
        survival: numeric('survival'),
        bonus: numeric('bonus'),
        description: text(data, 'description'),
        legs,
    };
    if (!next.distance || !next.speed || !next.multiplier)
        throw new Error(
            'Distance, cruising speed and ship time multiplier must be greater than zero.',
        );
    const days = voyageEstimate(next).days;
    if (!Number.isSafeInteger(Math.ceil(days)))
        throw new Error('The estimated travel time is too large.');
    if (draft && draft.phase !== 'draft')
        return voyageChange(
            {
                ...draft,
                plan: next,
                originalDays:
                    draft.originalDays ?? voyageEstimate(draft.plan).days,
                isCheckRequested: false,
            },
            'Revised voyage course',
            `${next.origin} → ${next.destination} · ${next.pace} · ${draft.checks.length} completed checks retained`,
        );
    return voyageChange(
        {
            plan: next,
            phase: 'draft',
            startedAt: null,
            endedAt: null,
            sea: draft?.sea ?? null,
            checks: [],
            isCheckRequested: false,
            delay: 0,
        },
        'Saved voyage plan',
        `${next.origin} → ${next.destination} · ${next.pace}`,
    );
}

export async function changeVoyage(
    actor: foundry.documents.Actor,
    host: ShipApplication,
    action: string,
): Promise<ShipChange | null> {
    const ship = getShipState(actor);
    const voyage = ship.voyage;
    if (action !== 'navigate' && !game.user.isGM) return null;
    if (
        action === 'plan' &&
        (!voyage || voyage.phase === 'draft' || voyage.phase === 'closed')
    )
        return editPlan(actor, host, voyage?.phase === 'draft' ? voyage : null);
    if (!voyage || voyage.phase === 'closed') return null;
    if (
        action === 'revise' &&
        (voyage.phase === 'active' || voyage.phase === 'paused')
    )
        return editPlan(actor, host, voyage);
    const { plan } = voyage;
    const now = game.time.worldTime;
    const secondsPerDay = game.time.calendar.componentsToTime({ day: 1 });
    const due = seaDueAt(voyage, secondsPerDay);
    const isDue = due !== null && now >= due;
    const isActive = voyage.phase === 'active';
    const last = voyage.checks.at(-1);
    if (
        action === 'sea' &&
        (voyage.phase === 'draft' ||
            ((isActive || voyage.phase === 'paused') && isDue))
    ) {
        const die = (await new foundry.dice.Roll('1d20').evaluate()).total;
        if (die === undefined)
            throw new Error('The Sea Roll did not produce a result.');
        const condition = seaCondition(die);
        return voyageChange(
            { ...voyage, sea: { die, rolledAt: now } },
            'Sea Roll',
            `d20 ${die} · ${condition.label} · DC ${condition.modifier >= 0 ? '+' : ''}${condition.modifier}`,
        );
    }
    if (action === 'start' && voyage.phase === 'draft' && voyage.sea) {
        const change = voyageChange(
            {
                ...voyage,
                phase: 'active',
                startedAt: now,
                originalDays: voyageEstimate(plan).days,
            },
            'Started voyage',
            `${plan.origin} → ${plan.destination}`,
        );
        return ship.rationSettledDay === null
            ? {
                  ...change,
                  watched: [...change.watched, 'rations'] as const,
                  relatedScopes: ['rations'],
                  update: {
                      ...change.update,
                      'system.rationSettledDay': getRationDay(now),
                  },
              }
            : change;
    }
    if (action === 'pause' && isActive)
        return voyageChange(
            { ...voyage, phase: 'paused' },
            'Paused voyage',
            plan.destination,
        );
    if (action === 'resume' && voyage.phase === 'paused')
        return voyageChange(
            { ...voyage, phase: 'active' },
            'Resumed voyage',
            plan.destination,
        );
    if (action === 'finish' && (isActive || voyage.phase === 'paused')) {
        const fields = [field('arrival', 'Arrival notes', '')];
        const data = await ask(
            host,
            'Close voyage',
            fields,
            'Close the voyage at the current world time.',
        );
        if (!data) return null;
        const day = getRationDay();
        if (ship.rationSettledDay !== null && ship.rationSettledDay < day)
            throw new Error(
                'Settle elapsed meals in Rations before closing the voyage.',
            );
        const change = voyageChange(
            {
                ...voyage,
                phase: 'closed',
                endedAt: game.time.worldTime,
                isCheckRequested: false,
            },
            'Closed voyage',
            `${plan.destination} · ${voyage.checks.length} checks. ${text(data, 'arrival')}`,
        );
        return { ...change, watched: [...change.watched, 'rations'] as const };
    }
    if (action === 'review' && last?.consequence === null) {
        const fields = [
            field('consequence', 'Consequence or ruling', ''),
            decimal('delay', 'Total added travel days', voyage.delay),
            field('component', 'Affected component', '', {
                kind: 'select',
                choices: [
                    { value: '', label: 'No component' },
                    ...ship.components
                        .filter((row) => row.armamentType !== 'weapon')
                        .map((row) => ({
                            value: row.id,
                            label: row.name,
                        })),
                ],
            }),
            integer('hpChange', 'Component HP change', 0, -1_000_000_000),
            field('cargo', 'Affected cargo', '', {
                kind: 'select',
                choices: [
                    { value: '', label: 'No cargo' },
                    ...ship.cargo.map((row) => ({
                        value: row.id,
                        label: row.name,
                    })),
                ],
            }),
            field('cargoChange', 'Cargo quantity change', 0, {
                kind: 'decimal',
                min: -1_000_000_000,
                isRequired: true,
            }),
        ];
        const data = await ask(
            host,
            'Review Navigation Check',
            fields,
            last.outcome,
        );
        if (!data) return null;
        const delay = quantityAt(data, fields, 'delay');
        const consequence = text(data, 'consequence');
        const component = ship.components.find(
            (row) =>
                row.armamentType !== 'weapon' &&
                row.id === text(data, 'component'),
        );
        const cargoRow = ship.cargo.find(
            (row) => row.id === text(data, 'cargo'),
        );
        const hpChange = quantityAt(data, fields, 'hpChange');
        const cargoChange = quantityAt(data, fields, 'cargoChange');
        if ((hpChange && !component) || (cargoChange && !cargoRow))
            throw new Error(
                'Select the affected component or cargo for each nonzero change.',
            );
        const hp = component
            ? Math.max(0, Math.min(component.maxHp, component.hp + hpChange))
            : 0;
        const quantity = (cargoRow?.quantity ?? 0) + cargoChange;
        if (quantity < 0 || quantity > 1_000_000_000)
            throw new Error('Cargo quantity would be out of range.');
        const cargo = cargoChange
            ? ship.cargo.map((row) =>
                  row === cargoRow ? { ...row, quantity } : row,
              )
            : ship.cargo;
        if (cargoChange > 0) validateLoad(ship, { ...ship, cargo });
        const result = voyageChange(
            {
                ...voyage,
                delay,
                checks: [
                    ...voyage.checks.slice(0, -1),
                    { ...last, consequence },
                ],
            },
            'Reviewed Navigation Check',
            [
                last.outcome,
                consequence,
                `${delay} added days`,
                component && hpChange
                    ? `${component.name}: ${component.hp} → ${hp} HP`
                    : '',
                cargoRow && cargoChange
                    ? `${cargoRow.name}: ${cargoRow.quantity} → ${quantity}`
                    : '',
            ]
                .filter(Boolean)
                .join(' · '),
        );
        return {
            ...result,
            watched: [...loadScopes, 'voyage'],
            relatedScopes: [
                ...(hpChange ? (['ship'] as const) : []),
                ...(cargoChange ? (['cargo'] as const) : []),
            ],
            update: {
                ...result.update,
                ...(hpChange
                    ? {
                          'system.components': ship.components.map((row) =>
                              row === component ? { ...row, hp } : row,
                          ),
                      }
                    : {}),
                ...(cargoChange ? { 'system.cargo': cargo } : {}),
            },
        };
    }
    if (
        !isActive ||
        !voyage.sea ||
        isDue ||
        last?.consequence === null ||
        voyage.checks.length >= voyageEstimate(plan).checks
    )
        return null;
    if (action === 'request' && !voyage.isCheckRequested)
        return voyageChange(
            { ...voyage, isCheckRequested: true },
            'Requested Navigation Check',
            plan.destination,
        );
    if (
        action === 'navigate' &&
        voyage.isCheckRequested &&
        canNavigate(voyage)
    ) {
        const die = (await new foundry.dice.Roll('1d20').evaluate()).total;
        if (die === undefined)
            throw new Error('The Navigation Check did not produce a result.');
        if (
            !canNavigate(voyage) ||
            (due !== null && game.time.worldTime >= due)
        )
            throw new Error(
                'Navigation permissions or sea conditions changed during the roll.',
            );
        const dc =
            voyageEstimate(plan).baseDc +
            plan.dcAdjustment +
            seaCondition(voyage.sea.die).modifier;
        const navigator: unknown = plan.navigatorId
            ? game.actors.get(plan.navigatorId)
            : undefined;
        const survival =
            ActorUtils.isCharacter(navigator) || ActorUtils.isNpc(navigator)
                ? AbilityUtils.getSkillModifier(navigator, 'sur')
                : plan.survival;
        const result = navigationResult(
            die,
            survival,
            effectiveQuality(ship, getRationDay()),
            plan.bonus,
            dc,
        );
        return voyageChange(
            {
                ...voyage,
                checks: [...voyage.checks, result],
                isCheckRequested: false,
            },
            'Navigation Check',
            `d20 ${die} + Survival ${result.survival} + navigation ${result.contribution} = ${result.total} vs DC ${dc} · ${result.outcome}`,
            false,
        );
    }
    return null;
}
