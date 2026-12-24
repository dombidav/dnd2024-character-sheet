import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { type FoundryStatus } from '@template/module-common';

/** Create the stdio MCP server and its read-only cached status tool. */
export function createFoundryMcpServer(
    readStatus: () => FoundryStatus | undefined,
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
    return server;
}
