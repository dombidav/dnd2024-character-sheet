import { afterEach, expect, it, vi } from 'vitest';
import {
    getArmamentGroups,
    getWeaponGroup,
    migrateArmamentGroups,
    moveWeaponToGroup,
    validateArmamentGroups,
} from '../../../src/features/combat/armament-state.ts';
import { editWeaponGroup } from '../../../src/features/combat/armament-groups.ts';
import { changeShipCombat } from '../../../src/features/combat/combat-editor.ts';
import * as editor from '../../../src/features/ship-manifest/ship-editor.ts';
import {
    type ShipApplication,
    type ShipComponent,
    type ShipState,
} from '../../../src/features/ship-manifest/ship.types.js';

const component = (id: string, name: string, hp = 10): ShipComponent => ({
    id,
    name,
    hp,
    maxHp: 10,
    ac: 15,
    dt: 3,
    kg: 100,
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it('migrates existing weapons into Cannon Battery, retaining mass and pooling health once', () => {
    const components = [
        component('hull', 'Hull'),
        component('b', 'Bow Ballista', 6),
        component('a', 'Aft Cannon', 9),
    ];
    const source = {
        components,
        stations: [{ id: 'battery', name: 'Cannon Battery' }],
        combat: { weapons: [{ componentId: 'a', stationId: 'other' }] },
    };
    migrateArmamentGroups(source);
    const [battery] = getArmamentGroups(components);
    expect(battery?.group).toMatchObject({
        name: 'Cannon Battery',
        stationId: 'battery',
        hp: 15,
        maxHp: 20,
        ac: 15,
        dt: 3,
        kg: 0,
    });
    expect(battery?.weapons.map(({ id }) => id)).toEqual(['a', 'b']);
    expect(
        battery?.weapons.every(
            (row) => row.hp === 0 && row.maxHp === 0 && row.kg === 100,
        ),
    ).toBe(true);
    expect(components[0]).toEqual(component('hull', 'Hull'));
    const migrated = structuredClone(source);
    migrateArmamentGroups(source);
    expect(source).toEqual(migrated);
});

it('sorts groups and their weapons, moves only membership and rejects deleting a populated group or assigned station', () => {
    const groups: ShipComponent[] = [
        {
            ...component('z', 'Zulu'),
            armamentType: 'group',
            stationId: 'battery',
            kg: 0,
        },
        {
            ...component('a', 'Alpha'),
            armamentType: 'group',
            stationId: 'battery',
            kg: 0,
        },
    ];
    const weapon = {
        ...component('w', 'Western Cannon', 0),
        maxHp: 0,
        armamentType: 'weapon' as const,
        groupId: 'z',
    };
    const rows = [...groups, weapon];
    const stations = [
        { id: 'battery', name: 'Battery', required: 2, assigned: 2 },
    ];
    expect(getArmamentGroups(rows).map(({ group }) => group.name)).toEqual([
        'Alpha',
        'Zulu',
    ]);
    const moved = moveWeaponToGroup(rows, 'w', 'a')!;
    expect(moved.slice(0, 2)).toEqual(groups);
    expect(getWeaponGroup({ components: moved } as ShipState, 'w')?.id).toBe(
        'a',
    );
    expect(moveWeaponToGroup(moved, 'w', 'a')).toBeNull();
    expect(weapon.groupId).toBe('z');
    expect(() =>
        validateArmamentGroups(
            moved.filter(({ id }) => id !== 'a'),
            stations,
        ),
    ).toThrow('Move all weapons');
    expect(() => validateArmamentGroups(moved, [])).toThrow(
        'Unassign weapon groups',
    );
    expect(() =>
        validateArmamentGroups(
            moved.filter(({ id }) => id !== 'z'),
            stations,
        ),
    ).not.toThrow();
});

it('creates, renames and removes empty groups and permits multiple groups at one station', async () => {
    vi.stubGlobal('game', { user: { isGM: true } });
    vi.stubGlobal('foundry', { utils: { randomID: () => 'new' } });
    const ship = {
        components: [
            {
                ...component('existing', 'Existing'),
                armamentType: 'group',
                stationId: 'battery',
                kg: 0,
            },
        ],
        stations: [
            { id: 'battery', name: 'Battery', required: 2, assigned: 2 },
        ],
    } as ShipState;
    const host = {} as ShipApplication;
    const form = new FormData();
    for (const [key, value] of Object.entries({
        name: 'Alpha',
        hp: '12',
        maxHp: '20',
        ac: '16',
        dt: '4',
        stationId: 'battery',
    }))
        form.set(key, value);
    const ask = vi.spyOn(editor, 'ask').mockResolvedValue(form);
    const added = await editWeaponGroup(ship, host, 'group-add');
    ship.components = added?.update['system.components'] as ShipComponent[];
    expect(ship.components[1]).toMatchObject({
        id: 'new',
        name: 'Alpha',
        hp: 12,
        maxHp: 20,
        stationId: 'battery',
    });
    form.set('name', 'Renamed');
    const edited = await editWeaponGroup(ship, host, 'group-edit', 'new');
    ship.components = edited?.update['system.components'] as ShipComponent[];
    expect(ship.components[1]?.name).toBe('Renamed');
    const armed = {
        ...ship,
        components: [
            ...ship.components,
            {
                ...component('w', 'Weapon', 0),
                maxHp: 0,
                armamentType: 'weapon' as const,
                groupId: 'new',
            },
        ],
    };
    await expect(
        editWeaponGroup(armed, host, 'group-remove', 'new'),
    ).rejects.toThrow('Move all weapons');
    form.set('reason', 'Empty');
    const removed = await editWeaponGroup(ship, host, 'group-remove', 'new');
    expect(removed?.update['system.components']).toEqual([ship.components[0]]);
    expect(ask).toHaveBeenCalledTimes(3);
});

it.each([
    'group-add',
    'group-edit',
    'group-remove',
    'settings',
    'weapon',
    'ammo',
])('blocks %s outside Edit mode before preparing a change', async (action) => {
    const actor = {} as foundry.documents.Actor;
    const host = {} as ShipApplication;
    await expect(
        changeShipCombat(actor, host, action, 'id', false),
    ).resolves.toBeNull();
});
