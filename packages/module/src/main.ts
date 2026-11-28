import { onInit, onSetup } from './lifecycle.ts';

Hooks.once('init', onInit);
Hooks.once('setup', onSetup);
