import { registerShipModel } from './features/ship-manifest/ship-model.ts';
import { registerShipSheet } from './features/ship-manifest/ship-sheet.ts';

export function onInit(): void {
    if (game.system.id !== 'dnd5e') return;
    registerShipModel();
    registerShipSheet();
}
