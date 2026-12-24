import { bridgeForOrigin } from '@template/module-common';
import { registerPairingMenu } from './features/pairing/pairing.ts';
import { type FoundryGame } from '@template/foundry-core';

/** Registers the GM pairing menu once the world is ready. */
export function onReady(): void {
    const current: FoundryGame = game;
    if (current.user.isGM && bridgeForOrigin(location.origin))
        registerPairingMenu();
}
