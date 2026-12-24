import { describe, expect, it } from 'vitest';
import { parsePairRequest, type PairRequest } from '../src/index.ts';

const request: PairRequest = {
    type: 'pair',
    version: 1,
    code: 'a'.repeat(32),
    status: {
        worldId: 'local-world',
        systemId: 'dnd5e',
        foundryVersion: '14.371',
        moduleVersion: '0.0.1',
    },
};

describe('MCP pairing protocol', () => {
    it('accepts the exact browser message', () => {
        expect(parsePairRequest(JSON.stringify(request))).toEqual(request);
    });

    it.each([
        'not JSON',
        'null',
        JSON.stringify({ ...request, version: 2 }),
        JSON.stringify({ ...request, code: 'short' }),
        JSON.stringify({ ...request, extra: true }),
        JSON.stringify({ ...request, status: null }),
        JSON.stringify({
            ...request,
            status: { ...request.status, extra: true },
        }),
        JSON.stringify({
            ...request,
            status: { ...request.status, worldId: '../world' },
        }),
    ])('rejects invalid pairing data %s', (input) => {
        expect(parsePairRequest(input)).toBeUndefined();
    });
});
