import { describe, expect, it } from 'vitest';
import { isAllowedUpgrade } from '../src/bridge-security.ts';

const origins = new Set(['http://localhost:30000', 'http://127.0.0.1:30000']);
const request = {
    url: '/foundry-mcp',
    headers: { host: '127.0.0.1:17345', origin: 'http://localhost:30000' },
};

describe('WebSocket upgrade validation', () => {
    it('allows the configured loopback origin at the exact local endpoint', () => {
        expect(isAllowedUpgrade(request, origins)).toBe(true);
    });

    it('rejects altered paths, hosts, and non-loopback origins', () => {
        expect(isAllowedUpgrade({ ...request, url: '/other' }, origins)).toBe(
            false,
        );
        expect(
            isAllowedUpgrade(
                {
                    ...request,
                    headers: { ...request.headers, host: 'localhost:17345' },
                },
                origins,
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
            ),
        ).toBe(false);
    });
});
