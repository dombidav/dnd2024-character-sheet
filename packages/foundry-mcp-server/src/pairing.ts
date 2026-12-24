import { parsePairRequest, type FoundryStatus } from '@template/module-common';

import { type PairingState } from './pairing.types.js';

/** Validate a pairing message against the currently active one-time code. */
export function readPairedStatus(
    text: string,
    state: PairingState,
    now: number,
): FoundryStatus | undefined {
    if (now >= state.expiresAt) return undefined;
    const request = parsePairRequest(text);
    return request?.code === state.code ? request.status : undefined;
}
