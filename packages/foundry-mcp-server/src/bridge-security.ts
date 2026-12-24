import { type IncomingHttpHeaders } from 'node:http';
import { bridgeForOrigin, bridgeUrl } from '@template/module-common';

export const endpoint = new URL(bridgeUrl);

/** Reject unsupported origins before loading credentials or opening a socket. */
export function getAllowedOrigins(origin?: string): ReadonlySet<string> {
    if (origin === undefined)
        return new Set(['http://localhost:30000', 'http://127.0.0.1:30000']);
    if (!bridgeForOrigin(origin))
        throw new Error('Unsupported FOUNDRY_MCP_ORIGIN.');
    return new Set([origin]);
}

/** Check the exact bridge URL, host, and configured loopback origin. */
export function isAllowedUpgrade(
    request: { url?: string; headers: IncomingHttpHeaders },
    allowedOrigins: ReadonlySet<string>,
    isSecure: boolean,
): boolean {
    const origin = request.headers.origin;
    if (
        request.url !== endpoint.pathname ||
        request.headers.host !== endpoint.host ||
        typeof origin !== 'string' ||
        !allowedOrigins.has(origin)
    )
        return false;
    const target = bridgeForOrigin(origin);
    return target !== undefined && target.startsWith('wss:') === isSecure;
}
