import { registerShipModel } from './features/ship-manifest/ship-model.ts';
import { registerShipSheet } from './features/ship-manifest/ship-sheet.ts';
import { registerShipWeaponModel } from './features/combat/weapon-item.ts';
import { registerShipWeaponSheet } from './features/combat/weapon-item-sheet.ts';
import { prepareWeaponImport } from './features/combat/weapon-import.ts';
import { MODULE_ID } from './module-id.ts';
import {
    initializeShipWeapons,
    registerWeaponCatalogSetting,
} from './features/combat/weapon-migration.ts';

export function onInit(): void {
    if (game.system.id !== 'dnd5e') return;
    registerShipModel();
    registerShipWeaponModel();
    registerShipWeaponSheet();
    registerWeaponCatalogSetting();
    registerShipSheet();
}

export async function onReady(): Promise<void> {
    if (game.system.id !== 'dnd5e') return;
    await initializeShipWeapons();
    const module = game.modules.get(MODULE_ID);
    // The module owns this optional public contract. Consumers discover it at runtime.
    if (module) Object.assign(module, { api: { prepareWeaponImport } });
}
