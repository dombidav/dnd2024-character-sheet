import { describe, expect, it } from 'vitest';
import {
    parseBridgeRequest,
    parseBridgeResponse,
    areBridgeArgsValid,
} from '../src/index.ts';

const id = 'a'.repeat(32);
const request = {
    type: 'request',
    id,
    tool: 'get_document',
    args: { uuid: 'Actor.ship' },
    expiresAt: Date.now() + 30_000,
};

describe('MCP request frames', () => {
    it('round-trips an allowed request and correlated response', () => {
        expect(parseBridgeRequest(JSON.stringify(request))).toEqual(request);
        const response = {
            type: 'response',
            id,
            isOk: true,
            result: { name: 'Szirén Dal' },
        };
        expect(parseBridgeResponse(JSON.stringify(response))).toEqual(response);
        expect(
            parseBridgeResponse(
                JSON.stringify({ ...response, error: 'extra' }),
            ),
        ).toBeUndefined();
    });

    it.each([
        { tool: 'eval' },
        { id: 'invalid' },
        { expiresAt: 0 },
        { expiresAt: Date.now() + 90_000 },
        { extra: 'extra' },
        { args: { uuid: 'Actor.ship', extra: true } },
        { args: { uuid: 'Actor.ship', fields: ['system..secret'] } },
    ])('rejects invalid frames %j', (update) => {
        expect(
            parseBridgeRequest(JSON.stringify({ ...request, ...update })),
        ).toBeUndefined();
    });

    it.each([
        '__proto__',
        'system.constructor.prototype',
        'system.-=name',
        'system..name',
    ])('rejects unsafe nested patches at %s', (key) => {
        expect(
            areBridgeArgsValid('update_document', {
                uuid: 'Actor.ship',
                data: { system: [{ [key]: true }] },
            }),
        ).toBe(false);
    });

    it.each([
        '../file',
        'file/..',
        'file/%2e%2e',
        'https://example.org/a',
        'C:\\file',
        '/file',
        'file?x',
    ])('rejects unsafe paths %s', (path) => {
        expect(areBridgeArgsValid('get_file', { path })).toBe(false);
    });

    it('bounds actual decoded file size, including base64 padding', () => {
        const path = 'worlds/game/test.webp';
        const data = 'A'.repeat(349526);
        expect(
            areBridgeArgsValid('upload_file', { path, base64: data + '==' }),
        ).toBe(true);
        expect(
            areBridgeArgsValid('upload_file', { path, base64: data + 'A=' }),
        ).toBe(false);
    });

    it('rejects ambiguous targets and missing weapon groups', () => {
        const target = {
            actorUuid: 'Actor.ship',
            packId: 'world.weapons',
            entryId: 'cannon',
        };
        expect(
            areBridgeArgsValid('import_item_to_actor', {
                ...target,
                destination: 'armament',
            }),
        ).toBe(false);
        expect(
            areBridgeArgsValid('import_item_to_actor', {
                ...target,
                destination: 'cargo',
                groupId: 'battery',
            }),
        ).toBe(false);
        expect(
            areBridgeArgsValid('import_item_to_actor', {
                ...target,
                destination: 'armament',
                groupId: 'battery',
            }),
        ).toBe(true);
        expect(
            areBridgeArgsValid('create_document', {
                documentName: 'Item',
                parentUuid: 'Actor.ship',
                packId: 'world.items',
                data: { name: 'Cannon' },
            }),
        ).toBe(false);
        expect(
            areBridgeArgsValid('configure_compendium', {
                packId: 'world.items',
                manageOwnership: true,
                isLocked: false,
            }),
        ).toBe(false);
    });
});
