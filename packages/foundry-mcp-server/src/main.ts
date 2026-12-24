import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import {
    createServer,
    type IncomingMessage,
    type ServerResponse,
} from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { WebSocketServer, type WebSocket } from 'ws';
import {
    pairedMessage,
    grantRejected,
    parsePairRequest,
    parseActorTypes,
    diagnosticsStart,
    type FoundryStatus,
} from '@template/module-common';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { DiagnosticStore } from './diagnostics.ts';
import { createFoundryMcpServer } from './mcp-server.ts';
import {
    endpoint,
    getAllowedOrigins,
    isAllowedUpgrade,
} from './bridge-security.ts';
import { getTlsOptions } from './tls.ts';
import { createHttpHandler } from './http-mcp.ts';
import { isValidPairingCode } from './pairing.ts';
import { GrantStore } from './grants.ts';
import { type PairingState } from './pairing.types.js';

const maxMessageBytes = 8192;
const pairingLifetimeMs = 5 * 60 * 1000;
const preAuthTimeoutMs = 10_000;
const allowedOrigins = getAllowedOrigins(process.env.FOUNDRY_MCP_ORIGIN);
const tlsOptions = getTlsOptions(process.env);
const tokenPath = process.env.FOUNDRY_MCP_HTTP_TOKEN_FILE;
if (tokenPath && !tlsOptions) throw new Error('HTTP MCP requires TLS.');
const shouldShowPairingCode = process.argv.includes('--show-code');
const directory = tokenPath
    ? dirname(tokenPath)
    : join(homedir(), '.foundry-mcp');
const diagnostics = new DiagnosticStore(join(directory, 'diagnostics'));
const grants = new GrantStore(directory);

let cachedStatus: FoundryStatus | undefined;
let actorTypes: string[] | undefined;
let pairingState: PairingState | undefined;
let activeSocket: WebSocket | undefined;
let isShuttingDown = false;

function rotatePairingCode(): void {
    pairingState = {
        code: randomBytes(16).toString('hex'),
        expiresAt: Date.now() + pairingLifetimeMs,
    };
    if (shouldShowPairingCode)
        process.stderr.write(
            `Foundry MCP pairing code: ${pairingState.code}\n`,
        );
}

function acceptPairing(text: string, origin: string): string | undefined {
    const request = parsePairRequest(text);
    if (!request) return;
    if (request.type !== 'pair') {
        if (!grants.isValid(origin, request)) return grantRejected;
        if (request.type === 'revoke') {
            grants.revoke();
            return;
        }
        cachedStatus = request.status;
        pairingState = undefined;
        return pairedMessage;
    }
    if (!pairingState) return;
    const now = Date.now();
    if (now >= pairingState.expiresAt) {
        rotatePairingCode();
        return;
    }
    if (!isValidPairingCode(request, pairingState, now)) return;
    let response = pairedMessage;
    if (request.rememberFor) {
        response = JSON.stringify(
            grants.issue(origin, request.status.worldId, request.rememberFor),
        );
    } else grants.revoke();
    cachedStatus = request.status;
    pairingState = undefined;
    return response;
}

function rejectHttp(_request: IncomingMessage, response: ServerResponse): void {
    response.writeHead(404).end();
}
const httpServer = tlsOptions
    ? createHttpsServer(
          tlsOptions,
          tokenPath
              ? createHttpHandler(
                    tokenPath,
                    () => cachedStatus,
                    diagnostics,
                    () => actorTypes,
                )
              : rejectHttp,
      )
    : createServer(rejectHttp);
const websocketServer = new WebSocketServer({
    noServer: true,
    maxPayload: maxMessageBytes,
    perMessageDeflate: false,
});
httpServer.on('upgrade', (request, socket, head) => {
    const origin = request.headers.origin;
    if (
        !origin ||
        request.socket.remoteAddress !== endpoint.hostname ||
        isShuttingDown ||
        !isAllowedUpgrade(request, allowedOrigins, tlsOptions !== undefined) ||
        activeSocket
    ) {
        socket.destroy();
        return;
    }
    websocketServer.handleUpgrade(request, socket, head, (websocket) => {
        activeSocket = websocket;
        let hasPaired = false;
        const authTimer = setTimeout(
            () => websocket.terminate(),
            preAuthTimeoutMs,
        );
        websocket.once('error', () => websocket.terminate());
        websocket.once('close', () => {
            clearTimeout(authTimer);
            activeSocket = undefined;
            cachedStatus = undefined;
            actorTypes = undefined;
            diagnostics.finish();
            if (hasPaired && !isShuttingDown) rotatePairingCode();
        });
        websocket.on('message', (data, isBinary) => {
            if (isBinary) {
                websocket.terminate();
                return;
            }
            const text = data.toString();
            if (hasPaired && cachedStatus) {
                if (text === '{"type":"disconnect","version":1}') {
                    try {
                        grants.revoke();
                    } catch {
                        process.stderr.write(
                            'Could not revoke the saved pairing.\n',
                        );
                    }
                    websocket.close(1000);
                    return;
                }
                if (text === diagnosticsStart && !diagnostics.active) {
                    diagnostics.start(cachedStatus);
                    return;
                }
                if (!diagnostics.active && !actorTypes) {
                    actorTypes = parseActorTypes(text);
                    if (actorTypes) return;
                }
                if (!diagnostics.isMessageAccepted(text)) websocket.terminate();
                return;
            }
            let response: string | undefined;
            try {
                response = acceptPairing(text, origin);
            } catch {
                process.stderr.write(
                    'Could not read or update the saved pairing.\n',
                );
            }
            if (!response) {
                websocket.terminate();
                return;
            }
            if (response === grantRejected) {
                websocket.send(response);
                websocket.close(1008);
                return;
            }
            hasPaired = true;
            clearTimeout(authTimer);
            websocket.send(response, (error) => {
                if (error) websocket.terminate();
            });
        });
    });
});

const mcpServer = tokenPath
    ? undefined
    : createFoundryMcpServer(
          () => cachedStatus,
          diagnostics,
          () => actorTypes,
      );

async function shutdown(): Promise<void> {
    if (isShuttingDown) return;
    isShuttingDown = true;
    diagnostics.finish();
    cachedStatus = undefined;
    actorTypes = undefined;
    pairingState = undefined;
    activeSocket?.terminate();
    websocketServer.close();
    httpServer.close();
    await mcpServer?.close();
    await diagnostics.flush();
}

process.once('SIGINT', () => void shutdown());
process.once('SIGTERM', () => void shutdown());
process.stdin.once('end', () => void shutdown());
process.stdin.once('close', () => void shutdown());

httpServer.listen(Number(endpoint.port), endpoint.hostname);
await once(httpServer, 'listening');
rotatePairingCode();
if (mcpServer) await mcpServer.connect(new StdioServerTransport());
else process.stdin.resume();
