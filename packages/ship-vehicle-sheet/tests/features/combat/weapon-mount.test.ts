import { afterEach, expect, it, vi } from 'vitest';
import {
    installedWeapon,
    SHIP_WEAPON_TYPE,
    weaponPresets,
} from '../../../src/features/combat/weapon-item.ts';
import {
    getStoredWeapons,
    mountWeapon,
    unmountWeapon,
} from '../../../src/features/combat/weapon-mount.ts';
import { migrateLegacyWeaponItems } from '../../../src/features/combat/weapon-migration.ts';
import { type OwnedShipWeapon } from '../../../src/features/combat/weapon-item.types.js';
import { loadTotals } from '../../../src/features/ship-manifest/ship-state.ts';
import {
    getShipState,
    SHIP_SUBTYPE,
} from '../../../src/features/ship-manifest/ship-model.ts';
import {
    type ShipComponent,
    type ShipState,
} from '../../../src/features/ship-manifest/ship.types.js';
import { initialCombat } from '../../../src/features/combat/combat-state.ts';
import { prepareWeaponImport } from '../../../src/features/combat/weapon-import.ts';

const group: ShipComponent = {
    id: 'group',
    name: 'Cannon Battery',
    armamentType: 'group',
    hp: 100,
    maxHp: 100,
    ac: 19,
    dt: 0,
    kg: 0,
    stationId: 'battery',
};
const item: OwnedShipWeapon = {
    id: 'cannon',
    componentId: 'cannon',
    name: 'Light Cannon',
    img: '',
    definition: { ...weaponPresets.Cannon },
};

function makeShip(): ShipState {
    return {
        kind: 'Ship',
        captain: '',
        lengthFt: 0,
        beamFt: 0,
        heightFt: 0,
        treasury: { cp: 0, sp: 0, gp: 0, pp: 0 },
        loyalty: 0,
        skill: 0,
        rationSettledDay: null,
        voyage: null,
        maintenance: null,
        revisions: {
            ship: '',
            crew: '',
            cargo: '',
            rations: '',
            combat: '',
            maintenance: '',
            voyage: '',
            note: '',
        },
        recent: [],
        components: [group],
        combat: initialCombat,
        stations: [
            { id: 'battery', name: 'Battery', required: 2, assigned: 2 },
        ],
        sailors: { count: 2, incapacitated: 0 },
        officers: [],
        cargo: [],
        rations: [],
        passengers: [],
        floodingLevel: 0,
        capacityKg: 20_000,
        weaponItems: [item],
    };
}

afterEach(() => vi.unstubAllGlobals());

function importFixture() {
    vi.stubGlobal('game', { user: { isGM: true } });
    const system = makeShip();
    delete system.weaponItems;
    const source = {
        name: 'Light Cannon',
        type: SHIP_WEAPON_TYPE,
        pack: 'world.weapons',
        uuid: 'Compendium.world.weapons.Item.cannon',
        system: item.definition,
        toObject() {
            return { name: this.name, system: this.system };
        },
    };
    const items = new Map<string, unknown>();
    const owned = {
        ...source,
        id: 'created',
        uuid: 'Actor.ship.Item.created',
        getFlag: () => undefined,
    };
    vi.stubGlobal('foundry', {
        documents: {
            Item: class {
                static [Symbol.hasInstance](value: unknown) {
                    return value === owned;
                }
            },
        },
        utils: { randomID: () => 'receipt' },
    });
    const createEmbeddedDocuments = vi.fn(async () => {
        items.set(owned.id, owned);
        return [owned];
    });
    const actor = {
        uuid: 'Actor.ship',
        isOwner: true,
        type: SHIP_SUBTYPE,
        system,
        items: {
            get: (id: string) => items.get(id),
            filter: (isMatch: (value: unknown) => boolean) =>
                Array.from(items.values()).filter(isMatch),
        },
        createEmbeddedDocuments,
        getFlag: () => undefined,
    } as unknown as foundry.documents.Actor;
    return {
        actor,
        source: source as unknown as foundry.documents.Item,
        system,
        createEmbeddedDocuments,
    };
}

it('previews a cargo import without writes and consumes the request once', async () => {
    const { actor, source, createEmbeddedDocuments } = importFixture();
    const operation = prepareWeaponImport(actor, source);
    expect(operation.preview).toMatchObject({
        destination: 'cargo',
        beforeKg: 200,
        afterKg: 1200,
    });
    expect(createEmbeddedDocuments).not.toHaveBeenCalled();
    expect(await operation.commit()).toMatchObject({
        status: 'created',
        itemUuid: 'Actor.ship.Item.created',
        loadKg: 1200,
    });
    await expect(operation.commit()).rejects.toThrow('already been used');
    expect(createEmbeddedDocuments).toHaveBeenCalledOnce();
});

it('refuses stale, overloaded and missing-group imports before creating an item', async () => {
    const { actor, source, system, createEmbeddedDocuments } = importFixture();
    expect(() => prepareWeaponImport(actor, source, 'missing')).toThrow(
        'target weapon group',
    );
    const operation = prepareWeaponImport(actor, source, group.id);
    system.revisions.cargo = 'changed';
    await expect(operation.commit()).rejects.toThrow('changed');
    system.capacityKg = 500;
    expect(() => prepareWeaponImport(actor, source)).toThrow('150%');
    expect(createEmbeddedDocuments).not.toHaveBeenCalled();
});

it('returns the owned weapon identity when mounting fails after creation', async () => {
    const { actor, source, createEmbeddedDocuments } = importFixture();
    const operation = prepareWeaponImport(actor, source, group.id);
    expect(operation.preview).toMatchObject({
        destination: 'armament',
        groupName: group.name,
    });
    expect(await operation.commit()).toMatchObject({
        status: 'partial',
        itemUuid: 'Actor.ship.Item.created',
        groupId: group.id,
    });
    expect(createEmbeddedDocuments).toHaveBeenCalledOnce();
});

it('mounts, moves and unmounts the same owned weapon without duplicating Item mass', () => {
    const ship = makeShip();
    expect(loadTotals(ship)).toMatchObject({
        goods: 1000,
        mounted: 0,
        total: 1200,
    });
    const change = mountWeapon(ship, item, group.id);
    expect(change?.summary).toBe('Mounted Light Cannon');
    ship.components = change?.update['system.components'] as ShipComponent[];
    expect(ship.components[1]).toMatchObject({
        id: item.componentId,
        itemId: item.id,
        groupId: group.id,
        hp: 0,
        maxHp: 0,
    });
    expect(loadTotals(ship)).toMatchObject({
        goods: 0,
        mounted: 1000,
        total: 1200,
    });
    expect(getStoredWeapons(ship)).toEqual([]);
    expect(mountWeapon(ship, item, group.id)).toBeNull();
    const removed = unmountWeapon(ship, item.componentId);
    ship.components = removed?.update['system.components'] as ShipComponent[];
    expect(ship.weaponItems).toEqual([item]);
    expect(getStoredWeapons(ship)).toEqual([item]);
    expect(loadTotals(ship)).toMatchObject({
        goods: 1000,
        mounted: 0,
        total: 1200,
    });
});

it('defaults new mounts to Cannon Battery and creates it when necessary', () => {
    vi.stubGlobal('foundry', { utils: { randomID: () => 'default' } });
    const ship = { ...makeShip(), components: [] };
    const mounted = mountWeapon(ship, item);
    expect(mounted?.update['system.components']).toEqual([
        expect.objectContaining({
            id: 'default',
            name: 'Cannon Battery',
            armamentType: 'group',
        }),
        expect.objectContaining({
            id: 'cannon',
            itemId: 'cannon',
            groupId: 'default',
            armamentType: 'weapon',
        }),
    ]);
    expect(() => mountWeapon(ship, item, 'invalid')).toThrow(
        'target weapon group',
    );
});

it('uses Item definitions for combat while preserving mount-specific ammunition and position', () => {
    const previous = {
        ...installedWeapon(item),
        position: 'Port',
        arc: 'Broadside',
        ammoId: 'rounds',
        attack: 1,
    };
    const edited = {
        ...item,
        definition: { ...item.definition, attack: 6, damageFormula: '5d10' },
    };
    expect(installedWeapon(edited, previous)).toMatchObject({
        attack: 6,
        damageFormula: '5d10',
        position: 'Port',
        arc: 'Broadside',
        ammoId: 'rounds',
    });
});

it('migrates each legacy mount into an owned item once and keeps its group and firing configuration', async () => {
    const legacy = {
        ...group,
        id: 'legacy',
        name: 'Old Cannon',
        armamentType: 'weapon' as const,
        groupId: group.id,
        hp: 0,
        maxHp: 0,
        kg: 700,
    };
    const raw = {
        ...makeShip(),
        components: [group, legacy],
        combat: {
            ...initialCombat,
            weapons: [
                {
                    ...installedWeapon(item),
                    componentId: 'legacy',
                    attack: 7,
                    ammoId: 'rounds',
                    position: 'Port',
                },
            ],
        },
        weaponItems: undefined,
    };
    const items: unknown[] = [];
    const create = vi.fn(
        async (type: string, data: Record<string, unknown>[]) => {
            expect(type).toBe('Item');
            for (const element of data)
                items.push({
                    ...element,
                    id: 'owned',
                    img: '',
                    getFlag: () => 'legacy',
                });
            return items;
        },
    );
    const update = vi.fn(async (changes: Record<string, unknown>) => {
        raw.components = changes['system.components'] as ShipComponent[];
        raw.combat = changes['system.combat'] as NonNullable<
            ShipState['combat']
        >;
    });
    const actor = {
        type: SHIP_SUBTYPE,
        system: raw,
        items,
        createEmbeddedDocuments: create,
        update,
    } as unknown as foundry.documents.Actor;
    await migrateLegacyWeaponItems(actor);
    await migrateLegacyWeaponItems(actor);
    expect(create).toHaveBeenCalledOnce();
    expect(items[0]).toMatchObject({
        type: SHIP_WEAPON_TYPE,
        name: 'Old Cannon',
        system: { kg: 700, attack: 7 },
    });
    const ship = getShipState(actor);
    expect(ship.components[1]).toMatchObject({
        id: 'legacy',
        itemId: 'owned',
        groupId: 'group',
    });
    expect(ship.combat?.weapons[0]).toMatchObject({
        componentId: 'legacy',
        ammoId: 'rounds',
        attack: 7,
        position: 'Port',
    });
    expect(loadTotals(ship)).toMatchObject({ goods: 0, mounted: 700 });
});
