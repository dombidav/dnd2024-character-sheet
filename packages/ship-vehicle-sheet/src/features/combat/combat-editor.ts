import { getMaintenance } from '../maintenance/maintenance-state.ts';
import { endShipTurnFire } from '../maintenance/maintenance-editor.ts';
import {
    ask,
    decimal,
    field,
    integer,
    quantityAt,
    text,
} from '../ship-manifest/ship-editor.ts';
import { getShipState } from '../ship-manifest/ship-model.ts';
import { validateAssignments } from '../ship-manifest/ship-state.ts';
import {
    type ShipApplication,
    type ShipChange,
} from '../ship-manifest/ship.types.js';
import {
    getCombat,
    combatMovement,
    isStationReady,
    moveShip,
    spendShipAction,
    weaponDamage,
} from './combat-state.ts';
import { type ShipCombat } from './combat.types.js';

const payloads = [
    'Standard',
    'Chain Shot',
    'Grapeshot',
    'Incendiary Bolt',
    'Grappling Bolt',
] as const;

export async function changeShipCombat(
    actor: foundry.documents.Actor,
    host: ShipApplication,
    action: string,
    id?: string,
): Promise<ShipChange | null> {
    const ship = getShipState(actor);
    const combat = getCombat(ship);
    const change = (
        next: ShipCombat,
        summary: string,
        detail = '',
        isGmOnly = false,
    ): ShipChange => ({
        scope: 'combat',
        watched: ['combat', 'ship', 'cargo', 'crew', 'rations', 'maintenance'],
        summary,
        detail,
        isGmOnly,
        update: { 'system.combat': next },
    });
    if (action === 'start' && game.user.isGM && !combat.isOpen)
        return change(
            {
                ...combat,
                turn: combat.turn + 1,
                isOpen: true,
                used: [],
                moved: 0,
                diagonals: 0,
                turns: 0,
                moveSpeed: 0,
            },
            'Started ship turn',
            `Turn ${combat.turn + 1}`,
            true,
        );
    if (action === 'end' && game.user.isGM && combat.isOpen) {
        const maintenance = getMaintenance(ship);
        const end = change(
            { ...combat, isOpen: false },
            'Ended ship turn',
            `Turn ${combat.turn}`,
            true,
        );
        if (!maintenance.fire && !maintenance.hasFoughtFire) return end;
        const fire = await endShipTurnFire(ship);
        return {
            ...end,
            detail: `${end.detail} · ${fire.detail}`,
            relatedScopes: ['ship', 'maintenance'],
            update: {
                ...end.update,
                'system.maintenance': fire.maintenance,
                'system.components': fire.components,
            },
        };
    }
    if (action === 'settings' && game.user.isGM) {
        const fields = [
            integer('wind', 'Wind speed (ft)', combat.windSpeed),
            integer('td', 'Base turning distance (ft)', combat.turningDistance),
            integer('heading', 'Heading (degrees)', combat.heading, 0, 359),
            integer('since', 'Distance since last turn (ft)', combat.sinceTurn),
        ];
        const data = await ask(host, 'Combat movement', fields);
        if (!data) return null;
        const get = (key: string) => quantityAt(data, fields, key);
        return change(
            {
                ...combat,
                windSpeed: get('wind'),
                turningDistance: get('td'),
                heading: get('heading'),
                sinceTurn: get('since'),
            },
            'Updated combat movement',
            `Wind speed ${get('wind')} ft · TD ${get('td')} ft · heading ${get('heading')}°`,
            true,
        );
    }
    if (action === 'move') {
        const { speed } = combatMovement(ship);
        if (speed <= 0 || !isStationReady(ship, 'sails'))
            throw new Error(
                'Move needs operational sails, an assigned crew and an officer.',
            );
        return change(
            { ...spendShipAction(ship, 'move'), moveSpeed: speed },
            'Started Move',
            `${speed} ft available`,
        );
    }
    if (
        action === 'straight' ||
        action === 'diagonal' ||
        action === 'left' ||
        action === 'right'
    ) {
        const next = moveShip(ship, action);
        return change(
            next,
            `Moved ship · ${action}`,
            `${next.moved} ft this Move · heading ${next.heading}°`,
        );
    }
    if (action === 'reassign') {
        const next = spendShipAction(ship, 'reassign');
        const fields = ship.stations.map((station) =>
            integer(station.id, station.name, station.assigned),
        );
        if (!fields.length)
            throw new Error('Record a station before assigning sailors.');
        const data = await ask(
            host,
            'Reassign crew',
            fields,
            'Record the assignments for sailors who have reached their stations.',
        );
        if (!data) return null;
        const stations = ship.stations.map((station) => ({
            ...station,
            assigned: quantityAt(data, fields, station.id),
        }));
        validateAssignments(ship, stations);
        if (
            stations.every(
                (station, i) => station.assigned === ship.stations[i]?.assigned,
            )
        )
            return null;
        const result = change(
            next,
            'Reassigned crew',
            stations
                .map(({ name, assigned }) => `${name} ${assigned}`)
                .join(' · '),
        );
        return {
            ...result,
            relatedScopes: ['crew'],
            update: { ...result.update, 'system.stations': stations },
        };
    }
    if (action === 'weapon' && game.user.isGM && id) {
        const component = ship.components.find((row) => row.id === id);
        if (!component) return null;
        const weapon = combat.weapons.find((row) => row.componentId === id);
        const select = (
            name: string,
            label: string,
            value: string,
            choices: { value: string; label: string }[],
        ) =>
            field(name, label, value, {
                kind: 'select',
                choices,
                isRequired: true,
            });
        const fields = [
            select(
                'kind',
                'Weapon',
                weapon?.kind ?? 'Cannon',
                ['Cannon', 'Ballista'].map((value) => ({
                    value,
                    label: value,
                })),
            ),
            select('station', 'Crew station', weapon?.stationId ?? '', [
                { value: '', label: 'Choose station' },
                ...ship.stations.map((row) => ({
                    value: row.id,
                    label: row.name,
                })),
            ]),
            select('ammo', 'Cargo ammunition', weapon?.ammoId ?? '', [
                { value: '', label: 'Choose ammunition' },
                ...ship.cargo
                    .filter((row) => row.category === 'Ammunition')
                    .map((row) => ({ value: row.id, label: row.name })),
            ]),
            select(
                'payload',
                'Ammunition effect',
                weapon?.payload ?? 'Standard',
                payloads.map((value) => ({ value, label: value })),
            ),
            field('position', 'Deck / position', weapon?.position ?? ''),
            field('arc', 'Firing arc', weapon?.arc ?? ''),
            integer(
                'attack',
                'Attack modifier',
                weapon?.attack ?? 4,
                -100,
                100,
            ),
            integer(
                'normal',
                'Normal range (ft, 0 for weapon default)',
                weapon?.normalRange ?? 0,
            ),
            integer(
                'long',
                'Long range (ft, 0 for weapon default)',
                weapon?.longRange ?? 0,
            ),
        ];
        const data = await ask(host, `Armament · ${component.name}`, fields);
        if (!data) return null;
        const kind = text(data, 'kind') === 'Ballista' ? 'Ballista' : 'Cannon';
        const payload =
            payloads.find((value) => value === text(data, 'payload')) ??
            'Standard';
        if (
            payload !== 'Standard' &&
            (kind === 'Cannon') !==
                (payload === 'Chain Shot' || payload === 'Grapeshot')
        )
            throw new Error(
                'This ammunition effect belongs to a different weapon type.',
            );
        const normalRange =
            quantityAt(data, fields, 'normal') ||
            (kind === 'Cannon' ? 300 : 120);
        const longRange =
            quantityAt(data, fields, 'long') ||
            (kind === 'Cannon' ? 1200 : 480);
        if (normalRange > longRange)
            throw new Error('Normal range must not exceed long range.');
        const next = {
            componentId: id,
            stationId: text(data, 'station', true),
            ammoId: text(data, 'ammo', true),
            kind,
            payload,
            position: text(data, 'position'),
            arc: text(data, 'arc'),
            attack: quantityAt(data, fields, 'attack'),
            normalRange,
            longRange,
        } as const;
        return change(
            {
                ...combat,
                weapons: [
                    ...combat.weapons.filter((row) => row.componentId !== id),
                    next,
                ],
            },
            'Configured armament',
            `${component.name} · ${kind} · ${normalRange}/${longRange} ft`,
            true,
        );
    }
    if (action !== 'cannons' && action !== 'ballistas') return null;
    const next = spendShipAction(ship, action);
    const candidates = combat.weapons.flatMap((weapon) => {
        if (
            weapon.kind !== (action === 'cannons' ? 'Cannon' : 'Ballista') ||
            !isStationReady(ship, weapon.stationId)
        )
            return [];
        const component = ship.components.find(
            (row) => row.id === weapon.componentId,
        );
        const ammo = ship.cargo.find(
            (row) => row.id === weapon.ammoId && row.category === 'Ammunition',
        );
        if (!component?.hp || !ammo || ammo.quantity < 1) return [];
        return [{ weapon, component, ammo }];
    });
    if (!candidates.length)
        throw new Error(
            'No operational weapons of this type have crew, an officer and ammunition.',
        );
    const fields = [
        field('weapons', 'Weapons to fire (one round each)', '', {
            kind: 'multi',
            isRequired: true,
            choices: candidates.map(({ weapon, component, ammo }) => ({
                value: component.id,
                label: `${component.name} · ${weapon.position || 'deck'} · ${weapon.arc || 'check arc'} · ${weapon.normalRange}/${weapon.longRange} ft · ${ammo.name} (${ammo.quantity})`,
            })),
        }),
        field('target', 'Target or component', '', { isRequired: true }),
        field('targetKind', 'Target type', 'Other', {
            kind: 'select',
            choices: ['Other', 'Hull', 'Sails'].map((value) => ({
                value,
                label: value,
            })),
        }),
        decimal('range', 'Distance to target (ft)', 0),
    ];
    const data = await ask(
        host,
        action === 'cannons' ? 'Fire cannons' : 'Fire ballistas',
        fields,
        'Confirm the target is inside every selected firing arc.',
    );
    if (!data) return null;
    const selected = new Set(data.getAll('weapons'));
    const volley = candidates.filter(({ component }) =>
        selected.has(component.id),
    );
    if (!volley.length) return null;
    const range = quantityAt(data, fields, 'range');
    const targetKind = text(data, 'targetKind');
    const spent = new Map<string, number>();
    for (const { weapon, ammo } of volley) {
        if (range > (weapon.payload === 'Grapeshot' ? 60 : weapon.longRange))
            throw new Error('A selected weapon is outside its maximum range.');
        if (
            (weapon.payload === 'Grapeshot' && targetKind === 'Hull') ||
            (weapon.payload === 'Chain Shot' && targetKind === 'Other')
        )
            throw new Error(
                'A selected ammunition effect is incompatible with the target type.',
            );
        const quantity = (spent.get(ammo.id) ?? 0) + 1;
        if (quantity > ammo.quantity)
            throw new Error(`Insufficient shared ammunition: ${ammo.name}.`);
        spent.set(ammo.id, quantity);
    }
    const results: string[] = [];
    for (const { weapon, component } of volley) {
        const formula = weaponDamage(weapon, targetKind);
        const damage =
            formula === '0'
                ? 0
                : (await new foundry.dice.Roll(formula).evaluate()).total;
        if (damage === undefined) throw new Error('Damage roll failed.');
        if (weapon.payload === 'Grapeshot') {
            results.push(
                `${component.name}: DC 15 Dexterity save · ${damage} piercing, ${Math.floor(damage / 2)} on success`,
            );
            continue;
        }
        const roll = await new foundry.dice.Roll(
            range > weapon.normalRange ? '2d20kl' : '1d20',
        ).evaluate();
        if (roll.total === undefined) throw new Error('Attack roll failed.');
        results.push(
            `${component.name}: ${roll.total} + (${weapon.attack}) = ${roll.total + weapon.attack} · ${damage} damage on hit${weapon.payload === 'Incendiary Bolt' ? ' · check ignition after applying HP' : ''}`,
        );
    }
    const cargo = ship.cargo.map((row) =>
        spent.has(row.id)
            ? { ...row, quantity: row.quantity - spent.get(row.id)! }
            : row,
    );
    const result = change(
        next,
        action === 'cannons' ? 'Fired cannons' : 'Fired ballistas',
        `${text(data, 'target', true)} · ${range} ft · ${volley.length} rounds · ${results.join(' · ')}`,
    );
    return {
        ...result,
        relatedScopes: ['cargo'],
        update: { ...result.update, 'system.cargo': cargo },
    };
}
