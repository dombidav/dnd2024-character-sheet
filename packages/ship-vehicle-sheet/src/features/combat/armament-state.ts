import {
    type ShipComponent,
    type ShipState,
    type ShipStation,
} from '../ship-manifest/ship.types.js';
import { type ShipCombat } from './combat.types.js';

const defaultGroupName = 'Cannon Battery';
const defaultGroupId = 'armament-cannon-battery';
const collator = new Intl.Collator(undefined, {
    numeric: true,
    sensitivity: 'base',
});

export function migrateArmamentGroups(source: Record<string, unknown>): void {
    if (!Array.isArray(source.components)) return;
    // Components are migrated before the existing component schema cleans them.
    const components = source.components as ShipComponent[];
    const combat = source.combat as ShipCombat | null | undefined;
    const configuredWeapons = Array.isArray(combat?.weapons)
        ? combat.weapons
        : [];
    const configuredIds = new Set(
        configuredWeapons.map(({ componentId }) => componentId),
    );
    const groups = components.filter((row) => row.armamentType === 'group');
    const groupIds = new Set(groups.map(({ id }) => id));
    const ungrouped = components.filter(
        (row) =>
            (row.armamentType === 'weapon' &&
                !groupIds.has(row.groupId ?? '')) ||
            (row.armamentType === undefined &&
                !['hull', 'sails', 'helm'].includes(row.id)) ||
            (!row.armamentType && configuredIds.has(row.id)),
    );
    if (!ungrouped.length) return;
    const existing = groups.find(
        (row) => collator.compare(row.name, defaultGroupName) === 0,
    );
    let group = existing;
    if (!group) {
        const stations = Array.isArray(source.stations)
            ? (source.stations as ShipStation[])
            : [];
        const previousStations = new Set(
            configuredWeapons
                .filter((weapon) =>
                    ungrouped.some(({ id }) => id === weapon.componentId),
                )
                .map(({ stationId }) => stationId)
                .filter((id) => id && stations.some((row) => row.id === id)),
        );
        const stationId =
            stations.find(
                (row) => collator.compare(row.name, defaultGroupName) === 0,
            )?.id ??
            (previousStations.size === 1 ? [...previousStations][0] : '') ??
            '';
        let id = defaultGroupId;
        for (
            let suffix = 2;
            components.some((row) => row.id === id);
            suffix += 1
        )
            id = `${defaultGroupId}-${suffix}`;
        group = {
            id,
            name: defaultGroupName,
            armamentType: 'group',
            groupId: '',
            itemId: '',
            stationId,
            hp: 0,
            maxHp: 0,
            ac: 0,
            dt: 0,
            kg: 0,
        };
        components.push(group);
    }
    // A legacy battery retains the sum of its weapons' current and maximum HP.
    // Weapon rows retain their identity and weight but no longer carry health.
    for (const weapon of ungrouped) {
        group.hp = Math.min(1_000_000_000, group.hp + (weapon.hp ?? 0));
        group.maxHp = Math.min(
            1_000_000_000,
            group.maxHp + (weapon.maxHp ?? 0),
        );
        group.ac = Math.max(group.ac, weapon.ac ?? 0);
        group.dt = Math.max(group.dt, weapon.dt ?? 0);
        weapon.armamentType = 'weapon';
        weapon.groupId = group.id;
        weapon.hp = weapon.maxHp = weapon.ac = weapon.dt = 0;
    }
}

export function getWeaponGroup(
    ship: ShipState,
    weaponId: string,
): ShipComponent | undefined {
    const weapon = ship.components.find(
        (row) => row.id === weaponId && row.armamentType === 'weapon',
    );
    return (
        weapon &&
        ship.components.find(
            (row) => row.id === weapon.groupId && row.armamentType === 'group',
        )
    );
}

export function getArmamentGroups(components: readonly ShipComponent[]) {
    const groups = components
        .filter((row) => row.armamentType === 'group')
        .sort((a, b) => collator.compare(a.name, b.name));
    const weaponsByGroup = new Map(
        groups.map(({ id }) => [id, [] as ShipComponent[]]),
    );
    for (const row of components) {
        if (row.armamentType === 'weapon')
            weaponsByGroup.get(row.groupId ?? '')?.push(row);
    }
    return groups.map((group) => ({
        group,
        weapons: (weaponsByGroup.get(group.id) ?? []).sort((a, b) =>
            collator.compare(a.name, b.name),
        ),
    }));
}

export function moveWeaponToGroup(
    components: readonly ShipComponent[],
    weaponId: string,
    groupId: string,
): ShipComponent[] | null {
    const weapon = components.find(
        (row) => row.id === weaponId && row.armamentType === 'weapon',
    );
    const group = components.find(
        (row) => row.id === groupId && row.armamentType === 'group',
    );
    if (!weapon || !group)
        throw new Error('The weapon or group is no longer available.');
    if (weapon.groupId === groupId) return null;
    return components.map((row) =>
        row === weapon ? { ...row, groupId } : row,
    );
}

export function validateArmamentGroups(
    components: readonly ShipComponent[],
    stations: readonly ShipStation[],
): void {
    const groups = new Set(
        components
            .filter((row) => row.armamentType === 'group')
            .map(({ id }) => id),
    );
    const stationIds = new Set(stations.map(({ id }) => id));
    const names = new Set<string>();
    for (const row of components) {
        if (row.armamentType === 'weapon' && !groups.has(row.groupId ?? ''))
            throw new Error(
                'Move all weapons to another group before removing this group.',
            );
        if (row.armamentType === 'weapon' && (row.hp !== 0 || row.maxHp !== 0))
            throw new Error('Weapon HP is managed by its group.');
        if (
            row.armamentType === 'group' &&
            row.stationId &&
            !stationIds.has(row.stationId)
        )
            throw new Error(
                'Unassign weapon groups before removing their station.',
            );
        if (row.armamentType === 'group') {
            const name = row.name.toLocaleLowerCase();
            if (names.has(name))
                throw new Error(
                    'A weapon group with this name already exists.',
                );
            names.add(name);
        }
    }
}
