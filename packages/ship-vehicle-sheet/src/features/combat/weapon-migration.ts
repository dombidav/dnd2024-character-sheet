import { MODULE_ID } from '../../module-id.ts';
import { getShipState, SHIP_SUBTYPE } from '../ship-manifest/ship-model.ts';
import { type ShipState } from '../ship-manifest/ship.types.js';
import { SHIP_WEAPON_TYPE, weaponPresets } from './weapon-item.ts';

const catalogSetting = 'shipWeaponCatalogCreated';
const catalogName = 'ship-weapon-compendium';
const catalogLabel = 'Ship Weapon Compendium';

export function registerWeaponCatalogSetting(): void {
    game.settings.register(MODULE_ID, catalogSetting, {
        name: catalogLabel,
        scope: 'world',
        config: false,
        type: Boolean,
        default: false,
    });
}

export async function createWeaponCatalog(): Promise<void> {
    if (game.settings.get(MODULE_ID, catalogSetting)) return;
    const collection = `world.${catalogName}`;
    const pack =
        game.packs.get(collection) ??
        game.packs.find(
            (entry) =>
                entry.title === catalogLabel &&
                entry.documentName === 'Item' &&
                entry.metadata.packageType === 'world',
        ) ??
        (await foundry.documents.collections.CompendiumCollection.createCompendium(
            {
                id: collection,
                name: catalogName,
                label: catalogLabel,
                type: 'Item',
                path: `packs/${catalogName}`,
                packageName: 'world',
                packageType: 'world',
                system: 'dnd5e',
            },
        ));
    if (pack.documentName !== 'Item')
        throw new Error('Ship Weapon Compendium must be an Item compendium.');
    const index = await pack.getIndex();
    const defaults = [
        {
            name: 'Light Cannon',
            type: SHIP_WEAPON_TYPE,
            system: { ...weaponPresets.Cannon },
        },
        {
            name: 'Light Ballista',
            type: SHIP_WEAPON_TYPE,
            system: { ...weaponPresets.Ballista },
        },
    ].filter(
        (data) =>
            !index.some(
                (row) => row.name === data.name && row.type === data.type,
            ),
    );
    if (defaults.length) {
        const created = await Item.implementation.createDocuments(defaults, {
            pack: pack.collection,
        });
        if (created.length !== defaults.length)
            throw new Error('Could not create all default ship weapons.');
    }
    await game.settings.set(MODULE_ID, catalogSetting, true);
}

export async function migrateLegacyWeaponItems(
    actor: foundry.documents.Actor,
): Promise<void> {
    const ship = getShipState(actor);
    const weapons = new Map(
        ship.combat?.weapons.map((row) => [row.componentId, row]),
    );
    const pending = ship.components.filter(
        (row) => row.armamentType === 'weapon' && !row.itemId,
    );
    if (pending.length) {
        const data = pending.map((row) => {
            const previous = weapons.get(row.id);
            const kind =
                previous?.kind ??
                (/ballista/i.test(row.name) ? 'Ballista' : 'Cannon');
            const preset = weaponPresets[kind];
            return {
                name: row.name,
                type: SHIP_WEAPON_TYPE,
                flags: { [MODULE_ID]: { legacyComponentId: row.id } },
                system: {
                    ...preset,
                    kg: row.kg,
                    crew: previous?.crew ?? preset.crew,
                    attack: previous?.attack ?? preset.attack,
                    attackFormula:
                        previous?.attackFormula ?? preset.attackFormula,
                    damageFormula:
                        previous?.damageFormula ?? preset.damageFormula,
                    damageType: previous?.damageType ?? preset.damageType,
                    normalRange: previous?.normalRange ?? preset.normalRange,
                    longRange: previous?.longRange ?? preset.longRange,
                },
            };
        });
        const created = await actor.createEmbeddedDocuments('Item', data);
        if (created.length !== data.length)
            throw new Error(`Could not migrate all weapons on ${actor.name}.`);
    }
    // The legacy component marker makes this retry-safe even if Item creation
    // succeeded but the following Actor update was interrupted.
    const current = getShipState(actor);
    const raw = actor.system as unknown as ShipState;
    if (
        current.components.some(
            (row, i) => row.itemId && row.itemId !== raw.components[i]?.itemId,
        )
    ) {
        await actor.update({
            'system.components': current.components,
            'system.combat': current.combat,
        });
    }
}

export async function initializeShipWeapons(): Promise<void> {
    if (!game.user.isActiveGM) return;
    for (const actor of game.actors) {
        if (actor.type !== SHIP_SUBTYPE) continue;
        try {
            await migrateLegacyWeaponItems(actor);
        } catch (error) {
            ui.notifications?.error(
                `Ship weapon migration for ${actor.name}: ${String(error)}`,
            );
        }
    }
    try {
        await createWeaponCatalog();
    } catch (error) {
        ui.notifications?.error(`Ship Weapon Compendium: ${String(error)}`);
    }
}
