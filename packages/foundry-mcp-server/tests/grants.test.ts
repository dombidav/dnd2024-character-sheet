import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    grantLifetime,
    sqyreOrigin,
    type GrantRequest,
} from '@template/module-common';
import { GrantStore } from '../src/grants.ts';

describe('remembered pairing', () => {
    let directory: string;
    let store: GrantStore;
    let request: GrantRequest;
    beforeEach(() => {
        directory = mkdtempSync(join(tmpdir(), 'foundry-grants-'));
        store = new GrantStore(directory);
        const grant = store.issue(sqyreOrigin, 'world', 'gm');
        request = {
            type: 'resume',
            version: 1,
            token: grant.token,
            userId: 'gm',
            status: {
                worldId: 'world',
                systemId: 'dnd5e',
                foundryVersion: '14.371',
                moduleVersion: '0.0.5',
            },
        };
    });
    afterEach(() => rmSync(directory, { recursive: true, force: true }));

    it('survives restart without storing the raw token and rejects other identities', () => {
        const disk = readFileSync(
            join(directory, 'pairing-grant.json'),
            'utf8',
        );
        expect(disk).not.toContain(request.token);
        const restarted = new GrantStore(directory);
        expect(restarted.isValid(sqyreOrigin, request)).toBe(true);
        expect(restarted.isValid('http://localhost:30000', request)).toBe(
            false,
        );
        expect(
            restarted.isValid(sqyreOrigin, { ...request, userId: 'other' }),
        ).toBe(false);
        expect(
            restarted.isValid(sqyreOrigin, {
                ...request,
                status: { ...request.status, worldId: 'other' },
            }),
        ).toBe(false);
        expect(
            restarted.isValid(sqyreOrigin, {
                ...request,
                token: '0'.repeat(64),
            }),
        ).toBe(false);
    });
    it('expires and revokes remembered access', () => {
        const expires = Date.now() + grantLifetime;
        vi.spyOn(Date, 'now').mockReturnValue(expires);
        expect(store.isValid(sqyreOrigin, request)).toBe(false);
        vi.restoreAllMocks();
        store.revoke();
        expect(store.isValid(sqyreOrigin, request)).toBe(false);
    });
});
