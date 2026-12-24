import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type WebSocket } from 'ws';
import {
    type FoundryStatus,
    type DiagnosticEvent,
    bridgeTools,
    writeTools,
} from '@template/module-common';
import { DiagnosticStore } from '../src/diagnostics.ts';
import { createFoundryMcpServer } from '../src/mcp-server.ts';
import { BridgeBroker } from '../src/bridge-broker.ts';

function mockSocket() {
    const sent: string[] = [];
    return {
        sent,
        socket: {
            readyState: 1,
            send: (text: string, callback?: (error?: Error) => void) => {
                sent.push(text);
                callback?.();
            },
        } as unknown as WebSocket,
    };
}

async function waitForRequest(sent: string[], index: number) {
    for (let attempt = 0; attempt < 20 && sent.length <= index; attempt++)
        await new Promise<void>((resolve) => setImmediate(resolve));
    if (!sent[index]) throw new Error('Expected a browser bridge request.');
    return JSON.parse(sent[index]);
}

function readToolResult(response: unknown) {
    if (!response || typeof response !== 'object' || !('content' in response))
        throw new Error('Expected tool content.');
    const content: unknown = response.content;
    if (!Array.isArray(content) || content[0]?.type !== 'text')
        throw new Error('Expected text tool result.');
    if (!('text' in content[0]) || typeof content[0].text !== 'string')
        throw new Error('Expected text tool result.');
    return JSON.parse(content[0].text);
}

describe('Foundry MCP status tool', () => {
    let directory: string;
    let store: DiagnosticStore;

    beforeEach(async () => {
        directory = await mkdtemp(join(tmpdir(), 'foundry-mcp-'));
        store = new DiagnosticStore(directory);
    });

    afterEach(async () => {
        store.finish();
        await rm(directory, { recursive: true, force: true, maxRetries: 3 });
    });

    it('returns disconnected before pairing and the latest cached status after pairing', async () => {
        let cached: FoundryStatus | undefined;
        const server = createFoundryMcpServer(
            () => cached,
            store,
            () =>
                cached ? ['character', 'ship-vehicle-sheet.ship'] : undefined,
        );
        const client = new Client({ name: 'test-client', version: '1.0.0' });
        const [clientTransport, serverTransport] =
            InMemoryTransport.createLinkedPair();
        await Promise.all([
            server.connect(serverTransport),
            client.connect(clientTransport),
        ]);
        try {
            const disconnected = await client.callTool({
                name: 'foundry_status',
                arguments: {},
            });
            expect(disconnected.content).toEqual([
                { type: 'text', text: JSON.stringify({ connected: false }) },
            ]);
            cached = {
                worldId: 'world',
                systemId: 'dnd5e',
                foundryVersion: '14.1',
                moduleVersion: '1.0.0',
            };
            const connected = await client.callTool({
                name: 'foundry_status',
                arguments: {},
            });
            expect(connected.content).toEqual([
                {
                    type: 'text',
                    text: JSON.stringify({ connected: true, ...cached }),
                },
            ]);
            const types = await client.callTool({
                name: 'get_actor_types',
                arguments: {},
            });
            expect(types.content).toEqual([
                {
                    type: 'text',
                    text: JSON.stringify({
                        connected: true,
                        systemId: 'dnd5e',
                        types: ['character', 'ship-vehicle-sheet.ship'],
                    }),
                },
            ]);
        } finally {
            await client.close();
            await server.close();
        }
    });

    it('summarizes, inspects and compares persisted runs through the MCP client', async () => {
        const status = {
            worldId: 'world',
            systemId: 'dnd5e',
            foundryVersion: '14.371',
            moduleVersion: '0.0.3',
        };
        const warning: DiagnosticEvent = {
            type: 'diagnostic',
            severity: 'warning',
            source: 'console',
            message: 'Folder unavailable',
            stack: 'at check (https://example.org/modules/demo/scripts/main-abcdefgh.js:12:34)',
            dropped: 0,
        };
        store.start(status);
        const baselineRunId = store.active!.runId;
        expect(store.isMessageAccepted(JSON.stringify(warning))).toBe(true);
        store.record(warning);
        store.record({ ...warning, message: 'Old warning' });
        store.finish();
        store.start({ ...status, moduleVersion: '0.0.4' });
        const candidateRunId = store.active!.runId;
        store.record({
            ...warning,
            severity: 'error',
            stack: warning.stack.replace(
                'abcdefgh.js:12:34',
                'ijklmnop.js:22:11',
            ),
        });
        store.record({ ...warning, message: 'New warning', dropped: 1 });
        expect(
            store.isMessageAccepted('{"type":"diagnostic-gap","dropped":2}'),
        ).toBe(true);
        expect(
            store.isMessageAccepted('{"type":"diagnostic-gap","dropped":-1}'),
        ).toBe(false);
        store.finish();
        await store.flush();
        const restored = new DiagnosticStore(directory);
        const server = createFoundryMcpServer(
            () => undefined,
            restored,
            () => undefined,
        );
        const client = new Client({ name: 'test-client', version: '1.0.0' });
        const [clientTransport, serverTransport] =
            InMemoryTransport.createLinkedPair();
        await Promise.all([
            server.connect(serverTransport),
            client.connect(clientTransport),
        ]);
        async function call(name: string, args: Record<string, unknown>) {
            const response = await client.callTool({ name, arguments: args });
            expect(response.isError).toBe(false);
            const content = response.content;
            if (!Array.isArray(content) || content[0]?.type !== 'text')
                throw new Error('Expected text');
            return JSON.parse(content[0].text);
        }
        try {
            const summary = await call('summarize_errors', {
                runId: baselineRunId,
                limit: 1,
            });
            expect(summary.errors).toHaveLength(1);
            expect(summary.errors[0]).toMatchObject({
                count: 2,
                severity: 'warning',
            });
            expect(summary.errors[0]).not.toHaveProperty('stack');
            const detail = await call('inspect_error', {
                runId: baselineRunId,
                errorId: summary.errors[0].errorId,
            });
            expect(detail.error.stack).toBe(warning.stack);
            const comparison = await call('compare_errors', {
                baselineRunId,
                candidateRunId,
            });
            expect(comparison.isPartial).toBe(true);
            expect(comparison.candidate.dropped).toBe(3);
            expect(
                comparison.changes.map(
                    (item: { change: string }) => item.change,
                ),
            ).toEqual(['severity_changed', 'not_observed', 'new']);
            expect(comparison.changes[0]).toMatchObject({
                before: 2,
                after: 1,
            });
            const invalid = await client.callTool({
                name: 'inspect_error',
                arguments: { errorId: '../private' },
            });
            expect(invalid.isError).toBe(true);
        } finally {
            await client.close();
            await server.close();
        }
    });

    it('exposes strict bridge tools and routes read, preview, and commit calls across MCP instances', async () => {
        const broker = new BridgeBroker();
        const { socket, sent } = mockSocket();
        broker.attach(socket);
        broker.isBridgeFrame('{"type":"bridge-ready","version":1}');
        const firstServer = createFoundryMcpServer(
            () => undefined,
            store,
            () => undefined,
            broker,
        );
        const secondServer = createFoundryMcpServer(
            () => undefined,
            store,
            () => undefined,
            broker,
        );
        const firstClient = new Client({
            name: 'first-http-client',
            version: '1.0.0',
        });
        const secondClient = new Client({
            name: 'second-http-client',
            version: '1.0.0',
        });
        const [firstClientTransport, firstServerTransport] =
            InMemoryTransport.createLinkedPair();
        const [secondClientTransport, secondServerTransport] =
            InMemoryTransport.createLinkedPair();
        await Promise.all([
            firstServer.connect(firstServerTransport),
            firstClient.connect(firstClientTransport),
            secondServer.connect(secondServerTransport),
            secondClient.connect(secondClientTransport),
        ]);
        try {
            const listed = await firstClient.listTools();
            const tools = new Map(
                listed.tools.map((tool) => [tool.name, tool]),
            );
            for (const name of bridgeTools) expect(tools.has(name)).toBe(true);
            for (const name of bridgeTools) {
                expect(tools.get(name)?.annotations?.readOnlyHint).toBe(
                    !writeTools.includes(name),
                );
            }
            expect(
                tools.get('delete_document')?.annotations?.destructiveHint,
            ).toBe(true);

            const unknownArgument = await firstClient.callTool({
                name: 'get_document_types',
                arguments: { documentName: 'Actor', extra: true },
            });
            expect(unknownArgument.isError).toBe(true);
            expect(sent).toHaveLength(0);
            const invalidDocument = await firstClient.callTool({
                name: 'get_document_types',
                arguments: { documentName: 'NotADocument' },
            });
            expect(invalidDocument.isError).toBe(true);
            expect(sent).toHaveLength(0);

            const readPromise = secondClient.callTool({
                name: 'get_document_types',
                arguments: { documentName: 'Actor' },
            });
            const readRequest = await waitForRequest(sent, 0);
            expect(readRequest.tool).toBe('get_document_types');
            broker.isBridgeFrame(
                JSON.stringify({
                    type: 'response',
                    id: readRequest.id,
                    isOk: true,
                    result: ['character'],
                }),
            );
            expect(readToolResult(await readPromise)).toEqual(['character']);

            const previewPromise = firstClient.callTool({
                name: 'create_document',
                arguments: { documentName: 'Actor', data: { name: 'Example' } },
            });
            const previewRequest = await waitForRequest(sent, 1);
            expect(previewRequest.tool).toBe('create_document');
            const changeId = 'c'.repeat(32);
            broker.isBridgeFrame(
                JSON.stringify({
                    type: 'response',
                    id: previewRequest.id,
                    isOk: true,
                    result: { changeId, preview: { documentName: 'Actor' } },
                }),
            );
            expect(readToolResult(await previewPromise)).toMatchObject({
                changeId,
                preview: { documentName: 'Actor' },
            });

            const commitPromise = secondClient.callTool({
                name: 'commit_change',
                arguments: { changeId },
            });
            const commitRequest = await waitForRequest(sent, 2);
            expect(commitRequest.tool).toBe('commit_change');
            broker.isBridgeFrame(
                JSON.stringify({
                    type: 'response',
                    id: commitRequest.id,
                    isOk: true,
                    result: { committed: true, documentUuid: 'Actor.example' },
                }),
            );
            expect(readToolResult(await commitPromise)).toMatchObject({
                committed: true,
                documentUuid: 'Actor.example',
            });
        } finally {
            await Promise.all([firstClient.close(), secondClient.close()]);
            await Promise.all([firstServer.close(), secondServer.close()]);
            broker.close();
        }
    });

    it('reports unsupported bridge operations to a client without bridge-ready', async () => {
        const broker = new BridgeBroker();
        const { socket, sent } = mockSocket();
        broker.attach(socket);
        const server = createFoundryMcpServer(
            () => undefined,
            store,
            () => undefined,
            broker,
        );
        const client = new Client({
            name: 'older-browser-client',
            version: '1.0.0',
        });
        const [clientTransport, serverTransport] =
            InMemoryTransport.createLinkedPair();
        await Promise.all([
            server.connect(serverTransport),
            client.connect(clientTransport),
        ]);
        try {
            const response = await client.callTool({
                name: 'get_document_types',
                arguments: { documentName: 'Actor' },
            });
            expect(response.isError).toBe(true);
            expect(readToolResult(response).error).toContain(
                'does not support',
            );
            expect(sent).toHaveLength(0);
        } finally {
            await client.close();
            await server.close();
            broker.close();
        }
    });
});
