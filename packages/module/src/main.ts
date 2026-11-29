import { onInit, onReady, onSetup } from './lifecycle.ts';

Hooks.once('init', onInit);
Hooks.once('setup', onSetup);
Hooks.once('ready', onReady);
