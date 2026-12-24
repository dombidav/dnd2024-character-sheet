import { isLocalGm, registerPairingMenu } from './features/pairing/pairing.ts';

/** Registers the GM pairing menu once the world is ready. */
export function onReady(): void {
    if (isLocalGm(game)) registerPairingMenu();
}
