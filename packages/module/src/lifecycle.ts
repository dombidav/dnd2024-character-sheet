import { settings, verbose } from './settings.ts';
import { registerPaperSheet } from './features/paper-sheet/paper-sheet.ts';
import { registerStatOverride } from './features/paper-sheet/paper-sheet-stats.ts';
import { registerInventoryChests } from './features/paper-sheet/paper-sheet-chest.ts';
import { configureSwipePaperSheets } from './features/paper-sheet/paper-sheet-mobile.ts';

/** Register module settings during Foundry initialization. */
export function onInit(): void {
    if (game.system.id !== 'dnd5e') return;
    settings.register();
    registerStatOverride();
    registerPaperSheet();
}

/** Initialize the verbose cache after saved settings become available. */
export function onSetup(): void {
    if (game.system.id !== 'dnd5e') return;
    verbose.initialize(settings.get('isVerbose'));
    configureSwipePaperSheets();
}

/** Index existing Chest actors and provision missing Chests after the world loads. */
export function onReady(): void {
    if (game.system.id === 'dnd5e') registerInventoryChests();
}
