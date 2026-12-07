import {
    registerSettings,
    loadSettings,
} from './features/shared-vision/settings.ts';
import { registerVision } from './features/shared-vision/vision.ts';
import { registerExploration } from './features/exploration/exploration.ts';
import { registerRuler } from './features/ruler-los/ruler.ts';
import { registerControls } from './features/shared-vision/controls.ts';
import { MODULE_ID } from './module-id.ts';

export function onInit(): void {
    if (game.system.id !== 'dnd5e') return;
    registerSettings();
    registerVision();
    registerExploration();
    registerRuler();
    registerControls();
}

export function onReady(): void {
    if (game.system.id !== 'dnd5e') return;
    loadSettings();
    Hooks.callAll(`${MODULE_ID}.settingsChanged`);
}
