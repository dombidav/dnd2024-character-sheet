import { spendShipAction } from '../combat/combat-state.ts';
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
import { crewTotals } from '../ship-manifest/ship-state.ts';
import {
    type ShipApplication,
    type ShipChange,
    type ShipState,
} from '../ship-manifest/ship.types.js';
import {
    crisisSeverity,
    effectiveQuality,
    fightFire,
    finishFire,
    fireCrew,
    getMaintenance,
    recordFloodRound,
} from './maintenance-state.ts';
import { type ShipMaintenance } from './maintenance.types.js';

async function roll(formula: string): Promise<number> {
    const { total } = await new foundry.dice.Roll(formula).evaluate();
    if (total === undefined)
        throw new Error('The roll did not produce a result.');
    return total;
}

export async function endShipTurnFire(ship: ShipState) {
    const current = getMaintenance(ship);
    const raw = current.fire ? await roll(`${current.fire}d6`) : 0;
    const hull = ship.components.find(({ id }) => id === 'hull');
    const result = finishFire(current, raw, hull);
    return {
        maintenance: result.maintenance,
        components: result.damage
            ? ship.components.map((row) =>
                  row.id === 'hull' ? { ...row, hp: result.hp ?? row.hp } : row,
              )
            : ship.components,
        detail: `Fire rolled ${raw} · Hull lost ${result.damage} HP · fire level ${result.maintenance.fire}`,
    };
}

export async function changeMaintenance(
    actor: foundry.documents.Actor,
    host: ShipApplication,
    action: string,
    id?: string,
): Promise<ShipChange | null> {
    const ship = getShipState(actor);
    const state = getMaintenance(ship);
    const change = (
        maintenance: ShipMaintenance,
        summary: string,
        detail: string,
        isGmOnly = true,
    ): ShipChange => ({
        scope: 'maintenance',
        watched: ['maintenance', 'ship', 'combat', 'crew', 'cargo'],
        isGmOnly,
        summary,
        detail,
        update: { 'system.maintenance': maintenance },
    });
    if (['fight', 'seal', 'pump', 'secure', 'progress'].includes(action)) {
        const combat = spendShipAction(ship, 'damage-control');
        const crisis = state.crises.find((row) => row.id === id);
        const leak = state.leaks.find((row) => row.id === id);
        const required =
            action === 'fight' && state.fire
                ? fireCrew[state.fire]
                : action === 'seal' && leak
                  ? 5
                  : action === 'pump' && ship.floodingLevel
                    ? 3
                    : action === 'secure' && state.hasCargoRisk
                      ? 3
                      : action === 'progress' &&
                          crisis &&
                          crisis.progress < crisis.required
                        ? crisis.severity * 2 + 1
                        : 0;
        if (!required) return null;
        const free = crewTotals(ship).free;
        const fields = [
            integer(
                'sailors',
                'Free sailors within 30 ft',
                Math.min(free, required),
                0,
                free,
            ),
            integer('helpers', 'Character Actions committed', 0, 0, required),
            field('lead', 'Officer / helpers / notes', ''),
        ];
        const data = await ask(
            host,
            'Damage Control',
            fields,
            `${required} crew places needed. Each committed character Action covers one place.`,
        );
        if (!data) return null;
        if (
            quantityAt(data, fields, 'sailors') +
                quantityAt(data, fields, 'helpers') <
            required
        )
            throw new Error(
                'There are not enough eligible sailors and helpers.',
            );
        let maintenance = state;
        let summary = 'Pumped water';
        let detail = '';
        if (action === 'fight') {
            maintenance = fightFire(state);
            summary = 'Fought fire';
            detail = maintenance.fire
                ? `Progress ${maintenance.fireProgress}/2`
                : 'Fire extinguished';
        } else if (action === 'seal') {
            maintenance = {
                ...state,
                leaks: state.leaks.filter((row) => row.id !== id),
            };
            summary = 'Sealed leak';
            detail = leak?.name ?? '';
        } else if (action === 'secure') {
            maintenance = { ...state, hasCargoRisk: false };
            summary = 'Secured cargo';
        } else if (action === 'progress' && crisis) {
            const progress = Math.min(
                crisis.required,
                crisis.progress + crisis.severity,
            );
            maintenance = {
                ...state,
                crises: state.crises.map((row) =>
                    row.id === id ? { ...row, progress } : row,
                ),
            };
            summary = `Responded to ${crisis.name}`;
            detail = `${progress}/${crisis.required} progress`;
        } else
            detail = `Flooding ${ship.floodingLevel} → ${ship.floodingLevel - 1}`;
        const result = change(
            maintenance,
            summary,
            [detail, text(data, 'lead')].filter(Boolean).join(' · '),
            false,
        );
        return {
            ...result,
            relatedScopes: action === 'pump' ? ['combat', 'ship'] : ['combat'],
            update: {
                ...result.update,
                'system.combat': combat,
                ...(action === 'pump'
                    ? { 'system.floodingLevel': ship.floodingLevel - 1 }
                    : {}),
            },
        };
    }
    if (!game.user.isGM) return null;
    if (action === 'expense') {
        const fields = [
            field('name', 'Expense', '', { isRequired: true }),
            field('kind', 'Category', 'Other', {
                kind: 'select',
                choices: ['Wages', 'Port', 'Repair', 'Training', 'Other'].map(
                    (value) => ({ value, label: value }),
                ),
            }),
            field('period', 'Period / reference', '', { isRequired: true }),
            decimal('gp', 'Total cost (gp)', 0),
        ];
        const data = await ask(host, 'Record expense', fields);
        if (!data) return null;
        const name = text(data, 'name', true);
        const kind = text(data, 'kind', true);
        const period = text(data, 'period', true);
        const gp = quantityAt(data, fields, 'gp');
        const entries = state.expenses ?? [];
        if (
            entries.some(
                (entry) =>
                    entry.name === name &&
                    entry.kind === kind &&
                    entry.period === period,
            )
        )
            throw new Error(
                'An expense with the same name, category and period is already recorded.',
            );
        return change(
            {
                ...state,
                expenses: [
                    ...entries,
                    {
                        id: foundry.utils.randomID(),
                        name,
                        kind,
                        period,
                        gp,
                        isPaid: false,
                    },
                ],
            },
            'Recorded expense',
            `${name} · ${period} · ${gp} gp`,
        );
    }
    if (action === 'paid' && id) {
        const expense = state.expenses?.find((row) => row.id === id);
        if (!expense || expense.isPaid) return null;
        const data = await ask(
            host,
            'Record payment',
            [],
            `Mark ${expense.name} paid (${expense.gp} gp).`,
        );
        if (!data) return null;
        return change(
            {
                ...state,
                expenses: state.expenses?.map((row) =>
                    row.id === id ? { ...row, isPaid: true } : row,
                ),
            },
            'Recorded payment',
            `${expense.name} · ${expense.gp} gp`,
        );
    }
    if (action === 'round') {
        const encounterId = game.combat?.id ?? 'manual';
        const round =
            game.combat?.round ??
            (state.floodEncounterId === encounterId ? state.floodRound + 1 : 1);
        const next = recordFloodRound(
            state,
            ship.floodingLevel,
            round,
            encounterId,
        );
        const data = await ask(
            host,
            'Settle combat round',
            [],
            `End of round ${round}: ${state.leaks.length} active leaks add ${state.leaks.length} flooding levels.`,
        );
        if (!data) return null;
        if (
            (game.combat?.id ?? 'manual') !== encounterId ||
            (game.combat && game.combat.round !== round)
        )
            throw new Error('The combat round changed.');
        const result = change(
            next.maintenance,
            'Settled combat round',
            `Round ${round} · flooding ${ship.floodingLevel} → ${next.flooding}${next.flooding > 4 ? ' · sinking threshold exceeded' : ''}`,
        );
        return {
            ...result,
            relatedScopes: ['ship'],
            update: { ...result.update, 'system.floodingLevel': next.flooding },
        };
    }
    if (
        action === 'fire' ||
        action === 'leak' ||
        action === 'crisis' ||
        action === 'quality'
    ) {
        const fields =
            action === 'fire'
                ? [integer('fire', 'Fire level', state.fire || 1, 0, 4)]
                : action === 'leak'
                  ? [field('name', 'Leak location', '', { isRequired: true })]
                  : action === 'crisis'
                    ? [
                          field('name', 'Crisis name', '', {
                              isRequired: true,
                          }),
                          field('detail', 'Consequences / context', ''),
                          field('severity', 'Severity', '1', {
                              kind: 'select',
                              choices: crisisSeverity.map((label, index) => ({
                                  label,
                                  value: String(index + 1),
                              })),
                          }),
                          integer('required', 'Progress required', 3, 1),
                      ]
                    : [
                          field('name', 'Effect / reason', '', {
                              isRequired: true,
                          }),
                          integer('modifier', 'CQ modifier', 0, -100, 100),
                          integer(
                              'days',
                              'Duration (days, 0 for indefinite)',
                              0,
                          ),
                      ];
        const data = await ask(
            host,
            action === 'fire'
                ? 'Record fire'
                : action === 'leak'
                  ? 'Record leak'
                  : action === 'crisis'
                    ? 'Record crisis'
                    : 'Record crew quality effect',
            fields,
        );
        if (!data) return null;
        if (action === 'fire') {
            const fire = quantityAt(data, fields, 'fire');
            return change(
                {
                    ...state,
                    fire,
                    fireProgress: fire && state.fire ? state.fireProgress : 0,
                },
                'Recorded fire',
                `Level ${state.fire} → ${fire}`,
            );
        }
        const name = text(data, 'name', true);
        const record = { id: foundry.utils.randomID(), name };
        if (action === 'leak')
            return change(
                { ...state, leaks: [...state.leaks, record] },
                'Recorded leak',
                name,
            );
        if (action === 'crisis')
            return change(
                {
                    ...state,
                    crises: [
                        ...state.crises,
                        {
                            ...record,
                            detail: text(data, 'detail'),
                            severity: Number(text(data, 'severity')),
                            required: quantityAt(data, fields, 'required'),
                            progress: 0,
                        },
                    ],
                },
                'Recorded crisis',
                name,
            );
        const days = quantityAt(data, fields, 'days');
        const modifier = quantityAt(data, fields, 'modifier');
        return change(
            {
                ...state,
                qualityEffects: [
                    ...state.qualityEffects,
                    {
                        ...record,
                        modifier,
                        expiresDay: days ? getRationDay() + days : null,
                    },
                ],
            },
            'Recorded crew quality effect',
            `${name} · ${modifier} CQ`,
        );
    }
    if (action === 'risk')
        return change(
            { ...state, hasCargoRisk: true },
            'Recorded cargo risk',
            '',
        );
    if (action === 'repair') {
        const damaged = ship.components.filter(
            (row) => row.armamentType !== 'weapon' && row.hp < row.maxHp,
        );
        if (!damaged.length) throw new Error('No components need repairs.');
        const fields = [
            field('place', 'Repair location', 'Sea', {
                kind: 'select',
                choices: ['Sea', 'Small', 'Commercial', 'Major'].map(
                    (value) => ({ value, label: value }),
                ),
            }),
            field('part', 'Port repair component', damaged[0]!.id, {
                kind: 'select',
                choices: damaged.map((row) => ({
                    value: row.id,
                    label: row.name,
                })),
            }),
            integer('total', 'Confirmed tools check total', 0, -100, 1000),
            field('lead', 'Repair lead / materials and expenses', '', {
                isRequired: true,
            }),
            field('material', 'Cargo reserve to consume', '', {
                kind: 'select',
                choices: [
                    { value: '', label: 'No reserve' },
                    ...ship.cargo
                        .filter((entry) => entry.category === 'Repair supplies')
                        .map((entry) => ({
                            value: entry.id,
                            label: `${entry.name} · ${entry.quantity} ${entry.unit}`,
                        })),
                ],
            }),
            decimal('consumed', 'Reserve quantity consumed', 0),
        ];
        const data = await ask(
            host,
            'Record repair work',
            fields,
            'At sea: DC 15. Small / Commercial / Major port: DC 12 / 10 / 8. Record the approved check and expense details.',
        );
        if (!data) return null;
        const place = text(data, 'place');
        const part = text(data, 'part');
        const material = ship.cargo.find(
            (row) =>
                row.category === 'Repair supplies' &&
                row.id === text(data, 'material'),
        );
        const consumed = quantityAt(data, fields, 'consumed');
        if (consumed && (!material || consumed > material.quantity))
            throw new Error(
                'The selected repair reserve does not have enough stock.',
            );
        const isSea = place === 'Sea';
        const day = getRationDay();
        const worked = state.repairDay === day ? state.repairedComponents : [];
        const affected = isSea
            ? damaged
            : damaged.filter((row) => row.id === part);
        if (affected.some((row) => worked.includes(row.id)))
            throw new Error(
                'Repair work was already recorded for one of these components today.',
            );
        const dc =
            place === 'Small'
                ? 12
                : place === 'Commercial'
                  ? 10
                  : place === 'Major'
                    ? 8
                    : 15;
        const check = quantityAt(data, fields, 'total');
        const raw =
            check < dc
                ? 0
                : await roll(
                      isSea
                          ? '1d6'
                          : place === 'Small'
                            ? '3d6'
                            : place === 'Commercial'
                              ? '4d6'
                              : '5d6',
                  );
        if (getRationDay() !== day)
            throw new Error('The world day changed during repair.');
        const hp = !raw
            ? 0
            : isSea
              ? Math.max(1, raw + effectiveQuality(ship, day))
              : 2 * Math.max(0, raw + effectiveQuality(ship, day));
        const ids = new Set(affected.map((row) => row.id));
        const components = ship.components.map((row) =>
            ids.has(row.id)
                ? { ...row, hp: Math.min(row.maxHp, row.hp + hp) }
                : row,
        );
        const result = change(
            {
                ...state,
                repairDay: day,
                repairedComponents: [...worked, ...ids],
            },
            'Recorded repair work',
            `${place} · Check ${check} vs DC ${dc} · ${hp} HP available per component · ${text(data, 'lead', true)}${material && consumed ? ` · Used ${consumed} ${material.unit} of ${material.name}` : ''}`,
        );
        return {
            ...result,
            relatedScopes: consumed ? ['ship', 'cargo'] : ['ship'],
            update: {
                ...result.update,
                'system.components': components,
                ...(consumed
                    ? {
                          'system.cargo': ship.cargo.map((row) =>
                              row === material
                                  ? {
                                        ...row,
                                        quantity: row.quantity - consumed,
                                    }
                                  : row,
                          ),
                      }
                    : {}),
            },
        };
    }
    return null;
}
