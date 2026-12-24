import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { WebSocketServer, type WebSocket } from 'ws';
import { pairedMessage, type FoundryStatus } from '@template/module-common';
import { createFoundryMcpServer } from './mcp-server.ts';
import { endpoint, isAllowedUpgrade } from './bridge-security.ts';
import { readPairedStatus } from './pairing.ts';
import { type PairingState } from './pairing.types.js';

const maxMessageBytes = 4096;
const pairingLifetimeMs = 5 * 60 * 1000;
const preAuthTimeoutMs = 10_000;
const allowedOrigins = new Set(
    process.env.FOUNDRY_MCP_ORIGIN
        ? [process.env.FOUNDRY_MCP_ORIGIN]
        : ['http://localhost:30000', 'http://127.0.0.1:30000'],
);
const shouldShowPairingCode = process.argv.includes('--show-code');

let cachedStatus: FoundryStatus | undefined;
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

function acceptPairing(text: string): FoundryStatus | undefined {
    if (!pairingState) return;
    const now = Date.now();
    if (now >= pairingState.expiresAt) {
        rotatePairingCode();
        return;
    }
    const status = readPairedStatus(text, pairingState, now);
    if (status) pairingState = undefined;
    return status;
}

const httpServer = createServer((_request, response) => {
    response.writeHead(404).end();
});
const websocketServer = new WebSocketServer({
    noServer: true,
    maxPayload: maxMessageBytes,
    perMessageDeflate: false,
});
httpServer.on('upgrade', (request, socket, head) => {
    if (
        request.socket.remoteAddress !== endpoint.hostname ||
        isShuttingDown ||
        !isAllowedUpgrade(request, allowedOrigins) ||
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
            if (hasPaired && !isShuttingDown) rotatePairingCode();
        });
        websocket.on('message', (data, isBinary) => {
            cachedStatus =
                hasPaired || isBinary
                    ? undefined
                    : acceptPairing(data.toString());
            if (!cachedStatus) {
                websocket.terminate();
                return;
            }
            hasPaired = true;
            clearTimeout(authTimer);
            websocket.send(pairedMessage, (error) => {
                if (error) websocket.terminate();
            });
        });
    });
});

const mcpServer = createFoundryMcpServer(() => cachedStatus);

async function shutdown(): Promise<void> {
    if (isShuttingDown) return;
    isShuttingDown = true;
    cachedStatus = undefined;
    pairingState = undefined;
    activeSocket?.terminate();
    websocketServer.close();
    httpServer.close();
    await mcpServer.close();
}

process.once('SIGINT', () => void shutdown());
process.once('SIGTERM', () => void shutdown());
process.stdin.once('end', () => void shutdown());
process.stdin.once('close', () => void shutdown());

httpServer.listen(Number(endpoint.port), endpoint.hostname);
await once(httpServer, 'listening');
rotatePairingCode();
await mcpServer.connect(new StdioServerTransport());
