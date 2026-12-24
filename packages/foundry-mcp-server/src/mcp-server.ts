import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
    bridgeTools,
    documentNames,
    writeTools,
    type BridgeTool,
    type FoundryStatus,
} from '@template/module-common';
import { z, type ZodRawShape } from 'zod';
import { type DiagnosticStore } from './diagnostics.ts';
import { registerErrorTools } from './error-tools.ts';
import { BridgeBroker } from './bridge-broker.ts';

const documentName = z.enum(documentNames);
const page = {
    offset: z.number().int().min(0).default(0),
    limit: z.number().int().min(1).max(100).default(25),
};
const stringQuery = z.string().max(256);
const objectData = z.record(z.string(), z.unknown());

const operationSchemas: Record<BridgeTool, ZodRawShape> = {
    get_document_types: { documentName },
    get_sheet_template: { documentName, type: z.string().max(128).optional() },
    list_documents: {
        documentName,
        parentUuid: z.string().max(256).optional(),
        type: z.string().max(128).optional(),
        query: stringQuery.optional(),
        ...page,
    },
    get_document: {
        uuid: z.string().min(1).max(256),
        fields: z.array(z.string().max(128)).max(32).optional(),
    },
    create_document: {
        documentName,
        parentUuid: z.string().max(256).optional(),
        packId: z.string().max(256).optional(),
        data: objectData,
    },
    update_document: { uuid: z.string().min(1).max(256), data: objectData },
    delete_document: { uuid: z.string().min(1).max(256) },
    list_compendiums: {
        documentName: documentName.optional(),
        query: stringQuery.optional(),
        ...page,
    },
    get_compendium: { packId: z.string().min(1).max(256) },
    list_compendium_entries: {
        packId: z.string().min(1).max(256),
        type: z.string().max(128).optional(),
        query: stringQuery.optional(),
        ...page,
    },
    create_compendium: {
        name: z.string().min(1).max(128),
        label: z.string().min(1).max(256),
        documentName: z.enum(['Actor', 'Item', 'JournalEntry', 'Scene']),
    },
    configure_compendium: {
        packId: z.string().min(1).max(256),
        isLocked: z.boolean().optional(),
        folderId: z.string().max(256).nullable().optional(),
        manageOwnership: z.literal(true).optional(),
    },
    delete_compendium: { packId: z.string().min(1).max(256) },
    import_item_to_actor: {
        actorUuid: z.string().min(1).max(256),
        packId: z.string().min(1).max(256),
        entryId: z.string().min(1).max(256),
        destination: z.enum(['cargo', 'armament']).optional(),
        groupId: z.string().max(256).optional(),
    },
    get_file_capabilities: {},
    list_files: { path: z.string().max(512), ...page },
    get_file: { path: z.string().min(1).max(512) },
    create_directory: { path: z.string().min(1).max(512) },
    upload_file: {
        path: z.string().min(1).max(512),
        base64: z.string().min(1).max(349528),
    },
    commit_change: { changeId: z.string().regex(/^[a-f0-9]{32}$/) },
};

const descriptions: Record<BridgeTool, string> = {
    get_document_types: 'List registered document types and their metadata.',
    get_sheet_template:
        'Read native document and system field schemas by documentName and optional type.',
    list_documents:
        'Search world documents or the embedded documents of parentUuid. Returns UUIDs for get_document.',
    get_document: 'Read one Foundry document, optionally selecting fields.',
    create_document:
        'Prepare a document creation and return its preview. Call commit_change only after reviewing and confirming the preview.',
    update_document:
        'Prepare a document update and return its preview. Call commit_change only after reviewing and confirming the preview.',
    delete_document:
        'Prepare a document deletion and return its preview. Call commit_change only after reviewing and confirming the preview.',
    list_compendiums:
        'List accessible compendium packs with bounded pagination.',
    get_compendium: 'Read metadata for one compendium pack.',
    list_compendium_entries:
        'List entries in a compendium pack with bounded pagination.',
    create_compendium:
        'Prepare compendium creation and return its preview. Call commit_change only after reviewing and confirming the preview.',
    configure_compendium:
        'Prepare compendium configuration and return its preview. Call commit_change only after reviewing and confirming the preview.',
    delete_compendium:
        'Prepare compendium deletion and return its preview. Call commit_change only after reviewing and confirming the preview.',
    import_item_to_actor:
        'Preview a compendium Item import. For ship weapons specify cargo, or armament with a groupId. Commit only after approval. A partial result identifies an existing Item. Inspect it before retrying.',
    get_file_capabilities: 'Report the paired browser file capabilities.',
    list_files:
        'List assets under worlds/<worldId> in Foundry data. Pass an empty path for the world root.',
    get_file: 'Read up to 256 KiB of a current-world media asset as base64.',
    create_directory:
        'Prepare directory creation and return its preview. Call commit_change only after reviewing and confirming the preview.',
    upload_file:
        'Prepare a base64 file upload and return its preview. Call commit_change only after reviewing and confirming the preview.',
    commit_change:
        'Commit a previously previewed change after the user has confirmed its preview.',
};

function result(data: unknown, isError = false) {
    return {
        content: [{ type: 'text' as const, text: JSON.stringify(data) }],
        isError,
    };
}

/** Register cached tools and operations routed to the paired browser. */
export function createFoundryMcpServer(
    readStatus: () => FoundryStatus | undefined,
    diagnostics: DiagnosticStore,
    readActorTypes: () => string[] | undefined,
    broker = new BridgeBroker(),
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
    for (const tool of bridgeTools) {
        const inputSchema = operationSchemas[tool];
        server.registerTool(
            tool,
            {
                description: descriptions[tool],
                annotations: {
                    readOnlyHint: !writeTools.includes(tool),
                    destructiveHint:
                        tool.startsWith('delete_') || tool === 'commit_change',
                },
                inputSchema: z.strictObject(inputSchema),
            },
            async (args) => {
                try {
                    return result(
                        await broker.request(
                            tool,
                            args as Record<string, unknown>,
                        ),
                    );
                } catch (error) {
                    return result(
                        {
                            error:
                                error instanceof Error
                                    ? error.message
                                    : 'Foundry request failed.',
                        },
                        true,
                    );
                }
            },
        );
    }
    return server;
}
