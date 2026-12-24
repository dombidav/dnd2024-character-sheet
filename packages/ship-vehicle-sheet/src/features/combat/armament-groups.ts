import {
    ask,
    field,
    integer,
    quantityAt,
    text,
} from '../ship-manifest/ship-editor.ts';
import {
    type ShipApplication,
    type ShipChange,
    type ShipComponent,
    type ShipState,
} from '../ship-manifest/ship.types.js';
import { moveWeaponToGroup, validateArmamentGroups } from './armament-state.ts';

function groupChange(
    ship: ShipState,
    components: ShipComponent[],
    summary: string,
    detail: string,
): ShipChange {
    validateArmamentGroups(components, ship.stations);
    return {
        scope: 'ship',
        watched: ['ship', 'crew', 'combat'],
        isGmOnly: true,
        summary,
        detail,
        update: { 'system.components': components },
    };
}

export function changeWeaponGroup(
    ship: ShipState,
    weaponId: string,
    groupId: string,
): ShipChange | null {
    if (!game.user.isGM) return null;
    const components = moveWeaponToGroup(ship.components, weaponId, groupId);
    if (!components) return null;
    const weapon = ship.components.find(({ id }) => id === weaponId);
    const group = ship.components.find(({ id }) => id === groupId);
    const previous = ship.components.find(({ id }) => id === weapon?.groupId);
    return groupChange(
        ship,
        components,
        `Moved ${weapon?.name}`,
        `Group: ${previous?.name ?? 'Unassigned'} → ${group?.name}`,
    );
}

export async function editWeaponGroup(
    ship: ShipState,
    host: ShipApplication,
    action: string,
    id?: string,
): Promise<ShipChange | null> {
    if (!game.user.isGM) return null;
    const group =
        action === 'group-add'
            ? undefined
            : ship.components.find(
                  (row) => row.id === id && row.armamentType === 'group',
              );
    if (action !== 'group-add' && !group) return null;
    if (action === 'group-remove' && group) {
        if (ship.components.some((row) => row.groupId === group.id))
            throw new Error(
                'Move all weapons to another group before removing this group.',
            );
        const data = await ask(host, `Remove ${group.name}`, [
            field('reason', 'Reason', '', { isRequired: true }),
        ]);
        if (!data) return null;
        return groupChange(
            ship,
            ship.components.filter((row) => row !== group),
            `Removed ${group.name}`,
            text(data, 'reason', true),
        );
    }
    if (action !== 'group-add' && action !== 'group-edit') return null;
    const fields = [
        field('name', 'Group name', group?.name ?? '', { isRequired: true }),
        integer('hp', 'Current HP', group?.hp ?? 0),
        integer('maxHp', 'Maximum HP', group?.maxHp ?? 0),
        integer('ac', 'Armor Class', group?.ac ?? 0),
        integer('dt', 'Damage threshold', group?.dt ?? 0),
        field('stationId', 'Crew station', group?.stationId ?? '', {
            kind: 'select',
            choices: [
                { value: '', label: 'Unassigned' },
                ...ship.stations.map(({ id, name }) => ({
                    value: id,
                    label: name,
                })),
            ],
        }),
    ];
    const data = await ask(
        host,
        group ? `Weapon group · ${group.name}` : 'New weapon group',
        fields,
    );
    if (!data) return null;
    const name = text(data, 'name', true);
    if (
        ship.components.some(
            (row) =>
                row.armamentType === 'group' &&
                row !== group &&
                row.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
        )
    )
        throw new Error('A weapon group with this name already exists.');
    const hp = quantityAt(data, fields, 'hp');
    const maxHp = quantityAt(data, fields, 'maxHp');
    if (hp > maxHp) throw new Error('Current HP must not exceed maximum HP.');
    const next: ShipComponent = {
        id: group?.id ?? foundry.utils.randomID(),
        name,
        hp,
        maxHp,
        ac: quantityAt(data, fields, 'ac'),
        dt: quantityAt(data, fields, 'dt'),
        kg: 0,
        armamentType: 'group',
        groupId: '',
        itemId: '',
        stationId: text(data, 'stationId'),
    };
    if (
        group &&
        group.name === next.name &&
        group.hp === next.hp &&
        group.maxHp === next.maxHp &&
        group.ac === next.ac &&
        group.dt === next.dt &&
        group.stationId === next.stationId
    )
        return null;
    const components = group
        ? ship.components.map((row) => (row === group ? next : row))
        : [...ship.components, next];
    return groupChange(
        ship,
        components,
        `${group ? 'Updated' : 'Added'} ${name}`,
        `${hp} / ${maxHp} HP · ${ship.stations.find((row) => row.id === next.stationId)?.name ?? 'Unassigned'}`,
    );
}
