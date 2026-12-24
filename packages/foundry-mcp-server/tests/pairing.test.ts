import { describe, expect, it } from 'vitest';
import { readPairedStatus } from '../src/pairing.ts';

const status = {
    worldId: 'world',
    systemId: 'dnd5e',
    foundryVersion: '14.1',
    moduleVersion: '1.0.0',
};
const code = 'a'.repeat(32);
const state = { code, expiresAt: 5000 };
const message = JSON.stringify({ type: 'pair', version: 1, code, status });

describe('pairing validation', () => {
    it('accepts a valid status before expiry', () => {
        expect(readPairedStatus(message, state, 4999)).toEqual(status);
    });

    it('rejects invalid codes, malformed messages, and expired codes', () => {
        expect(readPairedStatus(message, state, 5000)).toBeUndefined();
        expect(
            readPairedStatus(message.replace(code, 'b'.repeat(32)), state, 0),
        ).toBeUndefined();
        expect(readPairedStatus('{', state, 0)).toBeUndefined();
    });
});
