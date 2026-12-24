import { ask, confirmLoadChange } from '../ship-manifest/ship-editor.ts';
import { getShipState } from '../ship-manifest/ship-model.ts';
import {
    type ShipApplication,
    type ShipChange,
    type ShipComponent,
    type ShipState,
} from '../ship-manifest/ship.types.js';
import { validateArmamentGroups } from './armament-state.ts';
import { getWeaponItemData, SHIP_WEAPON_TYPE } from './weapon-item.ts';
import { type OwnedShipWeapon } from './weapon-item.types.js';

const watched = ['ship', 'cargo', 'rations', 'crew', 'combat'] as const;

export function mountWeapon(
    ship: ShipState,
    weapon: OwnedShipWeapon,
    targetGroupId?: string,
): ShipChange | null {
    let group = targetGroupId
        ? ship.components.find(
              (row) => row.armamentType === 'group' && row.id === targetGroupId,
          )
        : ship.components.find(
              (row) =>
                  row.armamentType === 'group' &&
                  row.name.toLocaleLowerCase() === 'cannon battery',
          );
    if (targetGroupId && !group)
        throw new Error('The target weapon group is no longer available.');
    const components = ship.components.slice();
    if (!group) {
        group = {
            id: foundry.utils.randomID(),
            name: 'Cannon Battery',
            armamentType: 'group',
            groupId: '',
            itemId: '',
            stationId:
                ship.stations.find(
                    (row) => row.name.toLocaleLowerCase() === 'cannon battery',
                )?.id ?? '',
            hp: 0,
            maxHp: 0,
            ac: 0,
            dt: 0,
            kg: 0,
        };
        components.push(group);
    }
    const mounted = components.find(
        (row) => row.armamentType === 'weapon' && row.itemId === weapon.id,
    );
    if (mounted?.groupId === group.id) return null;
    if (mounted) {
        components[components.indexOf(mounted)] = {
            ...mounted,
            groupId: group.id,
        };
    } else {
        if (components.some((row) => row.id === weapon.componentId))
            throw new Error('This weapon ID is already in use.');
        const row: ShipComponent = {
            id: weapon.componentId,
            itemId: weapon.id,
            name: weapon.name,
            armamentType: 'weapon',
            groupId: group.id,
            stationId: '',
            hp: 0,
            maxHp: 0,
            ac: 0,
            dt: 0,
            kg: weapon.definition.kg,
        };
        components.push(row);
    }
    validateArmamentGroups(components, ship.stations);
    return {
        scope: 'ship',
        watched,
        isGmOnly: true,
        summary: `${mounted ? 'Moved' : 'Mounted'} ${weapon.name}`,
        detail: `Group: ${group.name}`,
        update: { 'system.components': components },
    };
}

export function unmountWeapon(
    ship: ShipState,
    componentId: string,
): ShipChange | null {
    const row = ship.components.find(
        (component) =>
            component.id === componentId && component.armamentType === 'weapon',
    );
    if (!row?.itemId) return null;
    const hasItem =
        ship.weaponItems?.some((item) => item.id === row.itemId) ?? false;
    return {
        scope: 'ship',
        watched,
        isGmOnly: true,
        summary: `Unmounted ${row.name}`,
        detail: hasItem
            ? 'Moved to stored ship weapons.'
            : 'Removed the empty mount for the missing weapon item.',
        update: {
            'system.components': ship.components.filter(
                (component) => component !== row,
            ),
        },
    };
}

export function getStoredWeapons(ship: ShipState): OwnedShipWeapon[] {
    const mounted = new Set(
        ship.components
            .filter((row) => row.armamentType === 'weapon')
            .map(({ itemId }) => itemId),
    );
    return (ship.weaponItems ?? [])
        .filter((item) => !mounted.has(item.id))
        .sort((a, b) => a.name.localeCompare(b.name));
}

export async function receiveWeapon(
    actor: foundry.documents.Actor,
    host: ShipApplication,
    source: foundry.documents.Item,
): Promise<foundry.documents.Item | null> {
    if (!game.user.isGM || source.type !== SHIP_WEAPON_TYPE) return null;
    if (source.actor === actor) return source;
    if (source.actor)
        throw new Error(
            'Import a Ship Weapon from the Items directory or a compendium.',
        );
    const { ship, next, preview } = previewWeaponLoad(actor, source);
    if (
        (await confirmLoadChange(
            host,
            ship,
            next,
            `Received ${preview.name}`,
        )) === null
    )
        return null;
    return createOwnedWeapon(actor, source, preview.definition);
}

export function previewWeaponLoad(
    actor: foundry.documents.Actor,
    source: foundry.documents.Item,
) {
    const ship = getShipState(actor);
    const preview: OwnedShipWeapon = {
        id: 'preview',
        componentId: 'preview',
        name: source.name ?? 'Ship Weapon',
        img: source.img ?? 'icons/svg/item-bag.svg',
        definition: getWeaponItemData(source),
    };
    const next = {
        ...ship,
        weaponItems: [...(ship.weaponItems ?? []), preview],
    };
    return { ship, next, preview };
}

export async function createOwnedWeapon(
    actor: foundry.documents.Actor,
    source: foundry.documents.Item,
    definition: OwnedShipWeapon['definition'],
) {
    const [created] = await actor.createEmbeddedDocuments('Item', [
        {
            name: source.name,
            img: source.img,
            type: SHIP_WEAPON_TYPE,
            system: { ...definition },
        },
    ]);
    const item = created?.id ? actor.items.get(created.id) : undefined;
    if (!(item instanceof foundry.documents.Item))
        throw new Error('The weapon item could not be created.');
    return item;
}

export async function chooseWeapon(host: ShipApplication) {
    const pack = game.packs.get('world.ship-weapon-compendium');
    if (!pack || pack.documentName !== 'Item')
        throw new Error('Ship Weapon Compendium is unavailable.');
    const index = await pack.getIndex();
    const choices = [...index.values()]
        .filter((entry) => entry.type === SHIP_WEAPON_TYPE)
        .map((entry) => ({
            value: entry._id,
            label: entry.name ?? 'Ship Weapon',
        }))
        .sort((a, b) => a.label.localeCompare(b.label));
    if (!choices.length) throw new Error('No ship weapons in the compendium.');
    const result = await ask(host, 'Ship Weapon Compendium', [
        {
            kind: 'select',
            name: 'weapon',
            label: 'Weapon',
            value: choices[0]?.value ?? '',
            choices,
        },
    ]);
    const id = result?.get('weapon');
    return typeof id === 'string' ? pack.getDocument(id) : null;
}
