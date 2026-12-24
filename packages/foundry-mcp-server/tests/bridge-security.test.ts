import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { sqyreOrigin } from '@template/module-common';
import { getAllowedOrigins, isAllowedUpgrade } from '../src/bridge-security.ts';
import { getSqyreEnvironment, getTlsOptions } from '../src/tls.ts';

describe('Sqyre foreground startup', () => {
    it('uses the existing profile and pins the hosted origin even with local settings', () => {
        const directory = join('profile', 'FoundryMCP');
        expect(
            getSqyreEnvironment({
                LOCALAPPDATA: 'profile',
                FOUNDRY_MCP_ORIGIN: 'http://localhost:30000',
            }),
        ).toEqual({
            FOUNDRY_MCP_ORIGIN: sqyreOrigin,
            FOUNDRY_MCP_TLS_CERT: join(directory, 'loopback-cert.pem'),
            FOUNDRY_MCP_TLS_KEY: join(directory, 'loopback-key.pem'),
            FOUNDRY_MCP_HTTP_TOKEN_FILE: join(directory, 'codex-token'),
        });
    });

    it('honors explicit paths and fails closed on incomplete TLS configuration', () => {
        const env = getSqyreEnvironment({
            FOUNDRY_MCP_TLS_CERT: 'custom.pem',
            FOUNDRY_MCP_TLS_KEY: '',
            FOUNDRY_MCP_HTTP_TOKEN_FILE: 'custom-token',
        });
        expect(env.FOUNDRY_MCP_TLS_CERT).toBe('custom.pem');
        expect(env.FOUNDRY_MCP_HTTP_TOKEN_FILE).toBe('custom-token');
        expect(() => getTlsOptions(env)).toThrow('FOUNDRY_MCP_TLS_KEY');
    });
});

const origins = new Set(['http://localhost:30000', 'http://127.0.0.1:30000']);
const request = {
    url: '/foundry-mcp',
    headers: { host: '127.0.0.1:17345', origin: 'http://localhost:30000' },
};

describe('WebSocket upgrade validation', () => {
    it('allows the configured loopback origin at the exact local endpoint', () => {
        expect(isAllowedUpgrade(request, origins, false)).toBe(true);
        expect(isAllowedUpgrade(request, origins, true)).toBe(false);
    });

    it('rejects altered paths, hosts, and non-loopback origins', () => {
        expect(
            isAllowedUpgrade({ ...request, url: '/other' }, origins, false),
        ).toBe(false);
        expect(
            isAllowedUpgrade(
                {
                    ...request,
                    headers: { ...request.headers, host: 'localhost:17345' },
                },
                origins,
                false,
            ),
        ).toBe(false);
        expect(
            isAllowedUpgrade(
                {
                    ...request,
                    headers: {
                        ...request.headers,
                        origin: 'http://evil.example',
                    },
                },
                origins,
                false,
            ),
        ).toBe(false);
    });

    it('requires explicit opt-in and TLS for the exact campaign origin', () => {
        const hosted = {
            ...request,
            headers: { ...request.headers, origin: sqyreOrigin },
        };
        const allowed = getAllowedOrigins(sqyreOrigin);
        expect(isAllowedUpgrade(hosted, allowed, true)).toBe(true);
        expect(isAllowedUpgrade(hosted, allowed, false)).toBe(false);
        expect(isAllowedUpgrade(hosted, getAllowedOrigins(), true)).toBe(false);
        expect(isAllowedUpgrade(request, allowed, true)).toBe(false);
        expect(() =>
            getTlsOptions({ FOUNDRY_MCP_ORIGIN: sqyreOrigin }),
        ).toThrow('FOUNDRY_MCP_TLS_CERT');
        expect(getTlsOptions({})).toBeUndefined();
    });

    it.each([
        'https://www.sqyre.app',
        'https://other.us.sqyre.app',
        'http://echoes-of-mystra-6e06fb28.us.sqyre.app',
        'https://echoes-of-mystra-6e06fb28.us.sqyre.app.evil.example',
        'https://echoes-of-mystra-6e06fb28.us.sqyre.app/game',
        'http://localhost:30000/path',
        'http://localhost:65536',
        'http://127.0.0.1:80',
        'http://localhost:030000',
        'null',
    ])('rejects unsupported origin %s', (origin) => {
        expect(() => getAllowedOrigins(origin)).toThrow('Unsupported');
    });
});
