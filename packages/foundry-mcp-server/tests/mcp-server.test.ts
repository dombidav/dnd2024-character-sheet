import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { type FoundryStatus } from '@template/module-common';
import { createFoundryMcpServer } from '../src/mcp-server.ts';

describe('Foundry MCP status tool', () => {
    it('returns disconnected before pairing and the latest cached status after pairing', async () => {
        let cached: FoundryStatus | undefined;
        const server = createFoundryMcpServer(() => cached);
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
        } finally {
            await client.close();
            await server.close();
        }
    });
});
