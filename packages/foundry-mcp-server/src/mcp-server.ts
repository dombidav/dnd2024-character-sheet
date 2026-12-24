import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { type FoundryStatus } from '@template/module-common';
import { type DiagnosticStore } from './diagnostics.ts';
import { registerErrorTools } from './error-tools.ts';

/** Create the MCP server and its read-only cached status tool. */
export function createFoundryMcpServer(
    readStatus: () => FoundryStatus | undefined,
    diagnostics: DiagnosticStore,
    readActorTypes: () => string[] | undefined,
): McpServer {
    const server = new McpServer({
        name: 'foundry-mcp-server',
        version: '0.0.0',
    });
    server.registerTool(
        'foundry_status',
        {
            description:
                'Return the connection state and the metadata received at pairing.',
            annotations: { readOnlyHint: true },
        },
        async () => {
            const status = readStatus();
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            connected: !!status,
                            ...status,
                        }),
                    },
                ],
            };
        },
    );
    server.registerTool(
        'get_actor_types',
        {
            description:
                'List the Actor type identifiers registered in the paired Foundry world. Requires a compatible bridge.',
            annotations: { readOnlyHint: true },
        },
        async () => {
            const status = readStatus();
            const types = readActorTypes();
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            connected: !!status,
                            systemId: status?.systemId,
                            types: types ?? null,
                        }),
                    },
                ],
            };
        },
    );
    registerErrorTools(server, diagnostics);
    return server;
}
