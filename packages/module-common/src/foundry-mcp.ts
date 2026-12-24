import { type PairRequest } from './foundry-mcp.types.js';

export const bridgeUrl = 'ws://127.0.0.1:17345/foundry-mcp';
export const pairedMessage = '{"type":"paired","version":1}';

function isIdentifier(value: unknown): value is string {
    return typeof value === 'string' && /^[a-zA-Z0-9._+-]{1,128}$/.test(value);
}

export function parsePairRequest(text: string): PairRequest | undefined {
    let request: unknown;
    try {
        request = JSON.parse(text);
    } catch {
        return;
    }
    if (
        !request ||
        typeof request !== 'object' ||
        Object.keys(request).length !== 4 ||
        !('type' in request) ||
        request.type !== 'pair' ||
        !('version' in request) ||
        request.version !== 1 ||
        !('code' in request) ||
        typeof request.code !== 'string' ||
        !/^[a-f0-9]{32}$/.test(request.code) ||
        !('status' in request)
    )
        return;
    const status = request.status;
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
        type: 'pair',
        version: 1,
        code: request.code,
        status: {
            worldId: status.worldId,
            systemId: status.systemId,
            foundryVersion: status.foundryVersion,
            moduleVersion: status.moduleVersion,
        },
    };
}
