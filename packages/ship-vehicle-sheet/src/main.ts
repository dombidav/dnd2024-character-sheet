import { onInit, onReady } from './lifecycle.ts';

Hooks.once('init', onInit);
Hooks.once('ready', onReady);
