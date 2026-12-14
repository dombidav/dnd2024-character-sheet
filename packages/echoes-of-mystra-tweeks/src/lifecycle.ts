import {
    registerSettings,
    loadSettings,
} from './features/shared-vision/settings.ts';
import { registerVision } from './features/shared-vision/vision.ts';
import { registerExploration } from './features/exploration/exploration.ts';
import { registerRuler } from './features/ruler-los/ruler.ts';
import { registerControls } from './features/shared-vision/controls.ts';
import { MODULE_ID } from './module-id.ts';
import { registerResolutionNotifications } from './features/resolution-notifications/resolution.ts';
import { registerTokenizerFolders } from './features/tokenizer-folders/folders.ts';
import {
    registerElevationLabels,
    loadElevationSetting,
} from './features/elevation-labels/elevation.ts';

export function onInit(): void {
    if (game.system.id !== 'dnd5e') return;
    registerResolutionNotifications();
    registerTokenizerFolders();
    registerSettings();
    registerVision();
    registerElevationLabels();
    registerExploration();
    registerRuler();
    registerControls();
}

export function onReady(): void {
    if (game.system.id !== 'dnd5e') return;
    loadSettings();
    loadElevationSetting();
    Hooks.callAll(`${MODULE_ID}.settingsChanged`);
}
