import { describe, expect, it } from 'vitest';
import { isValidPairingCode } from '../src/pairing.ts';
import { type PairRequest } from '@template/module-common';

const status = {
    worldId: 'world',
    systemId: 'dnd5e',
    foundryVersion: '14.1',
    moduleVersion: '1.0.0',
};
const code = 'a'.repeat(32);
const state = { code, expiresAt: 5000 };
const message: PairRequest = { type: 'pair', version: 1, code, status };

describe('pairing validation', () => {
    it('accepts a valid status before expiry', () => {
        expect(isValidPairingCode(message, state, 4999)).toBe(true);
    });

    it('rejects invalid and expired codes', () => {
        expect(isValidPairingCode(message, state, 5000)).toBe(false);
        expect(
            isValidPairingCode({ ...message, code: 'b'.repeat(32) }, state, 0),
        ).toBe(false);
    });
});
