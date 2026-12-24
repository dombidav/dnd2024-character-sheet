import {
    type PairRequest,
    type GrantRequest,
    type PairingGrant,
    type FoundryStatus,
} from './foundry-mcp.types.js';

export const bridgeUrl = 'ws://127.0.0.1:17345/foundry-mcp';
export const secureBridgeUrl = 'wss://127.0.0.1:17345/foundry-mcp';
export const sqyreOrigin = 'https://echoes-of-mystra-6e06fb28.us.sqyre.app';
export const pairedMessage = '{"type":"paired","version":1}';
export const grantRejected = '{"type":"grant-rejected","version":1}';
export const grantLifetime = 7 * 24 * 60 * 60 * 1000;

/** Match canonical browser origins only. The hosted game always requires TLS. */
export function bridgeForOrigin(origin: string): string | undefined {
    if (origin === sqyreOrigin) return secureBridgeUrl;
    const local =
        /^http:\/\/(?:localhost|127\.0\.0\.1)(?::([1-9]\d{0,4}))?$/.exec(
            origin,
        );
    if (!local) return;
    const port = Number(local[1]);
    if (port === 80 || port > 65535) return;
    return bridgeUrl;
}

function isIdentifier(value: unknown): value is string {
    return typeof value === 'string' && /^[a-zA-Z0-9._+-]{1,128}$/.test(value);
}

export function parseActorTypes(text: string): string[] | undefined {
    let value: unknown;
    try {
        value = JSON.parse(text);
    } catch {
        return;
    }
    if (
        !value ||
        typeof value !== 'object' ||
        Object.keys(value).length !== 2 ||
        !('type' in value) ||
        value.type !== 'actor-types' ||
        !('types' in value) ||
        !Array.isArray(value.types) ||
        value.types.length > 128 ||
        !value.types.every(isIdentifier)
    )
        return;
    return [...new Set(value.types)];
}

function parseStatus(status: unknown): FoundryStatus | undefined {
    if (
        !status ||
        typeof status !== 'object' ||
        Object.keys(status).length !== 4 ||
        !('worldId' in status) ||
        !isIdentifier(status.worldId) ||
        !('systemId' in status) ||
        !isIdentifier(status.systemId) ||
        !('foundryVersion' in status) ||
        !isIdentifier(status.foundryVersion) ||
        !('moduleVersion' in status) ||
        !isIdentifier(status.moduleVersion)
    )
        return;
    return {
        worldId: status.worldId,
        systemId: status.systemId,
        foundryVersion: status.foundryVersion,
        moduleVersion: status.moduleVersion,
    };
}

export function parsePairRequest(
    text: string,
): PairRequest | GrantRequest | undefined {
    let request: unknown;
    try {
        request = JSON.parse(text);
    } catch {
        return;
    }
    if (
        !request ||
        typeof request !== 'object' ||
        !('type' in request) ||
        !('version' in request) ||
        request.version !== 1 ||
        !('status' in request)
    )
        return;
    const status = parseStatus(request.status);
    if (!status) return;
    if (request.type === 'pair') {
        if (
            !('code' in request) ||
            typeof request.code !== 'string' ||
            !/^[a-f0-9]{32}$/.test(request.code)
        )
            return;
        const pair: PairRequest = {
            type: 'pair',
            version: 1,
            code: request.code,
            status,
        };
        if ('rememberFor' in request) {
            if (!isIdentifier(request.rememberFor)) return;
            pair.rememberFor = request.rememberFor;
        }
        return Object.keys(request).length === Object.keys(pair).length
            ? pair
            : undefined;
    }
    if (
        (request.type !== 'resume' && request.type !== 'revoke') ||
        Object.keys(request).length !== 5 ||
        !('token' in request) ||
        typeof request.token !== 'string' ||
        !/^[a-f0-9]{64}$/.test(request.token) ||
        !('userId' in request) ||
        !isIdentifier(request.userId)
    )
        return;
    return {
        type: request.type,
        version: 1,
        token: request.token,
        userId: request.userId,
        status,
    };
}

export function parseGrant(text: string): PairingGrant | undefined {
    let value: unknown;
    try {
        value = JSON.parse(text);
    } catch {
        return;
    }
    if (
        !value ||
        typeof value !== 'object' ||
        Object.keys(value).length !== 2 ||
        !('token' in value) ||
        typeof value.token !== 'string' ||
        !/^[a-f0-9]{64}$/.test(value.token) ||
        !('expiresAt' in value) ||
        typeof value.expiresAt !== 'number' ||
        !Number.isSafeInteger(value.expiresAt) ||
        value.expiresAt <= Date.now() ||
        value.expiresAt > Date.now() + grantLifetime
    )
        return;
    return { token: value.token, expiresAt: value.expiresAt };
}
