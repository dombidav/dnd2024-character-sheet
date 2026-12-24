import { type PairRequest } from '@template/module-common';

import { type PairingState } from './pairing.types.js';

/** Validate a pairing message against the currently active one-time code. */
export function isValidPairingCode(
    request: PairRequest,
    state: PairingState,
    now: number,
): boolean {
    return now < state.expiresAt && request.code === state.code;
}
