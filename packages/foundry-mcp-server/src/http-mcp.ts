import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { type IncomingMessage, type ServerResponse } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { type FoundryStatus } from '@template/module-common';
import { endpoint } from './bridge-security.ts';
import { createFoundryMcpServer } from './mcp-server.ts';
import { type DiagnosticStore } from './diagnostics.ts';
import { type BridgeBroker } from './bridge-broker.ts';

/** Serve authenticated local MCP requests without sharing transport state between clients. */
export function createHttpHandler(
    tokenPath: string,
    readStatus: () => FoundryStatus | undefined,
    diagnostics: DiagnosticStore,
    readActorTypes: () => string[] | undefined,
    broker: BridgeBroker,
) {
    const token = readFileSync(tokenPath, 'utf8').trim();
    if (!/^[a-f0-9]{64}$/.test(token))
        throw new Error('Invalid local MCP token.');
    const expected = Buffer.from(`Bearer ${token}`);
    return async (request: IncomingMessage, response: ServerResponse) => {
        if (request.url !== '/mcp') {
            response.writeHead(404).end();
            return;
        }
        if (
            request.socket.remoteAddress !== endpoint.hostname ||
            request.headers.host !== endpoint.host ||
            request.headers.origin !== undefined
        ) {
            response.writeHead(403).end();
            return;
        }
        const credential = Buffer.from(request.headers.authorization ?? '');
        if (
            credential.length !== expected.length ||
            !timingSafeEqual(credential, expected)
        ) {
            response.writeHead(401).end();
            return;
        }
        if (request.method !== 'POST') {
            response.writeHead(405, { Allow: 'POST' }).end();
            return;
        }
        const server = createFoundryMcpServer(
            readStatus,
            diagnostics,
            readActorTypes,
            broker,
        );
        const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true,
        });
        response.once('close', () => void server.close());
        try {
            await server.connect(transport);
            await transport.handleRequest(request, response);
        } catch {
            if (!response.headersSent) response.writeHead(400);
            response.end();
        }
    };
}
