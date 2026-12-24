import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
    type FoundryStatus,
    type DiagnosticEvent,
} from '@template/module-common';
import { DiagnosticStore } from '../src/diagnostics.ts';
import { createFoundryMcpServer } from '../src/mcp-server.ts';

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
});
