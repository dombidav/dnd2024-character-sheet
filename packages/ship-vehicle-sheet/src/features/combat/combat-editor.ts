import { getMaintenance } from '../maintenance/maintenance-state.ts';
import { endShipTurnFire } from '../maintenance/maintenance-editor.ts';
import { ask, integer, quantityAt } from '../ship-manifest/ship-editor.ts';
import { getShipState } from '../ship-manifest/ship-model.ts';
import { validateAssignments } from '../ship-manifest/ship-state.ts';
import {
    type ShipApplication,
    type ShipChange,
} from '../ship-manifest/ship.types.js';
import {
    getCombat,
    crewCommitted,
    combatMovement,
    isStationReady,
    moveShip,
    spendShipAction,
} from './combat-state.ts';
import { type ShipCombat } from './combat.types.js';
import { changeArmament } from './armament-editor.ts';

export async function changeShipCombat(
    actor: foundry.documents.Actor,
    host: ShipApplication,
    action: string,
    id?: string,
    isEditing = false,
): Promise<ShipChange | null> {
    if (
        (action === 'settings' ||
            action === 'weapon' ||
            action === 'ammo' ||
            action.startsWith('group-')) &&
        (!isEditing || !game.user.isGM)
    )
        return null;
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
                shots: [],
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
            stations.some(
                ({ id, assigned }) => assigned < crewCommitted(combat, id),
            )
        )
            throw new Error(
                'Sailors who have fired stay committed to their station until the next ship turn.',
            );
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
    return changeArmament(ship, host, action, id);
}
