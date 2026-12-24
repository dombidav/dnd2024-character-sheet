import { type IncomingHttpHeaders } from 'node:http';
import { bridgeUrl } from '@template/module-common';

export const endpoint = new URL(bridgeUrl);

/** Check the exact bridge URL, host, and configured loopback origin. */
export function isAllowedUpgrade(
    request: { url?: string; headers: IncomingHttpHeaders },
    allowedOrigins: ReadonlySet<string>,
): boolean {
    const origin = request.headers.origin;
    if (
        request.url !== endpoint.pathname ||
        request.headers.host !== endpoint.host ||
        typeof origin !== 'string' ||
        !allowedOrigins.has(origin)
    )
        return false;
    try {
        const url = new URL(origin);
        return (
            url.protocol === 'http:' &&
            (url.hostname === 'localhost' || url.hostname === '127.0.0.1') &&
            url.origin === origin
        );
    } catch {
        return false;
    }
}
