import {
    type BridgeArguments,
    type BridgeRequest,
    type BridgeResponse,
    type BridgeTool,
} from './bridge.types.js';

export const documentNames = [
    'Actor',
    'Item',
    'JournalEntry',
    'JournalEntryPage',
    'Scene',
    'Token',
    'Wall',
    'Tile',
    'Region',
    'Note',
    'AmbientLight',
    'AmbientSound',
    'Drawing',
    'MeasuredTemplate',
] as const;

export const bridgeTools = [
    'get_document_types',
    'get_sheet_template',
    'list_documents',
    'get_document',
    'create_document',
    'update_document',
    'delete_document',
    'list_compendiums',
    'get_compendium',
    'list_compendium_entries',
    'create_compendium',
    'configure_compendium',
    'delete_compendium',
    'import_item_to_actor',
    'get_file_capabilities',
    'list_files',
    'get_file',
    'create_directory',
    'upload_file',
    'commit_change',
] as const;

export const writeTools: readonly BridgeTool[] = [
    'create_document',
    'update_document',
    'delete_document',
    'create_compendium',
    'configure_compendium',
    'delete_compendium',
    'import_item_to_actor',
    'create_directory',
    'upload_file',
    'commit_change',
];

function isRecord(value: unknown): value is Record<string, unknown> {
    return (
        value !== null &&
        typeof value === 'object' &&
        Object.getPrototypeOf(value) === Object.prototype
    );
}

function isId(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        /^[a-zA-Z0-9_+-]{1,128}$/.test(value) &&
        value !== '__proto__' &&
        value !== 'constructor' &&
        value !== 'prototype'
    );
}

function isUuid(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        value.length <= 512 &&
        value.split('.').every(isId)
    );
}

function isRequestId(value: unknown): value is string {
    return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
}

function hasControlCharacters(value: string): boolean {
    for (let index = 0; index < value.length; index++) {
        const code = value.charCodeAt(index);
        if (code < 32 || code === 127) return true;
    }
    return false;
}

function isPath(value: unknown): boolean {
    return (
        typeof value === 'string' &&
        value.length <= 512 &&
        !/[\\:?#%]/.test(value) &&
        !hasControlCharacters(value) &&
        value
            .split('/')
            .every(
                (part) =>
                    part.trim() === part &&
                    part !== '' &&
                    part !== '.' &&
                    part !== '..',
            )
    );
}

function isSafeData(value: unknown, depth = 0): boolean {
    if (depth > 16) return false;
    if (Array.isArray(value))
        return value.every((child) => isSafeData(child, depth + 1));
    if (isRecord(value))
        return Object.entries(value).every(
            ([key, child]) =>
                key.length <= 128 &&
                !key
                    .split('.')
                    .some(
                        (segment) =>
                            !segment ||
                            segment === '__proto__' ||
                            segment === 'constructor' ||
                            segment === 'prototype' ||
                            segment.startsWith('-='),
                    ) &&
                isSafeData(child, depth + 1),
        );
    return (
        value === null ||
        typeof value === 'string' ||
        typeof value === 'boolean' ||
        (typeof value === 'number' && Number.isFinite(value))
    );
}

const isDocument = (value: unknown) =>
    documentNames.some((name) => name === value);
const isPackDocument = (value: unknown) =>
    ['Actor', 'Item', 'JournalEntry', 'Scene'].some((name) => name === value);
const isText = (value: unknown) =>
    typeof value === 'string' &&
    value.length <= 256 &&
    !hasControlCharacters(value);
const isData = (value: unknown) =>
    isRecord(value) && Object.keys(value).length > 0 && isSafeData(value);
const page = {
    offset: (value: unknown) =>
        typeof value === 'number' && Number.isSafeInteger(value) && value >= 0,
    limit: (value: unknown) =>
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= 100,
};
const search = { ...page, query: isText };
const document = { documentName: isDocument };
const pack = { packId: isUuid };
const target = { uuid: isUuid };
const file = { path: isPath };
const argumentsByTool: Record<BridgeTool, BridgeArguments> = {
    get_document_types: { required: document },
    get_sheet_template: { required: document, optional: { type: isUuid } },
    list_documents: {
        required: document,
        optional: { ...search, parentUuid: isUuid, type: isUuid },
    },
    get_document: {
        required: target,
        optional: {
            fields: (value) =>
                Array.isArray(value) &&
                value.length > 0 &&
                value.length <= 32 &&
                value.every(isUuid),
        },
    },
    create_document: {
        required: { ...document, data: isData },
        optional: { ...pack, parentUuid: isUuid },
    },
    update_document: { required: { ...target, data: isData } },
    delete_document: { required: target },
    list_compendiums: { required: {}, optional: { ...search, ...document } },
    get_compendium: { required: pack },
    list_compendium_entries: {
        required: pack,
        optional: { ...search, type: isUuid },
    },
    create_compendium: {
        required: {
            documentName: isPackDocument,
            name: isId,
            label: (value) => isText(value) && !!String(value).trim(),
        },
    },
    configure_compendium: {
        required: pack,
        optional: {
            isLocked: (value) => typeof value === 'boolean',
            folderId: (value) => value === null || isId(value),
            manageOwnership: (value) => value === true,
        },
    },
    delete_compendium: { required: pack },
    import_item_to_actor: {
        required: { ...pack, actorUuid: isUuid, entryId: isId },
        optional: {
            destination: (value) => value === 'cargo' || value === 'armament',
            groupId: isId,
        },
    },
    get_file_capabilities: { required: {} },
    list_files: {
        required: { path: (value) => value === '' || isPath(value) },
        optional: page,
    },
    get_file: { required: file },
    create_directory: { required: file },
    upload_file: {
        required: {
            ...file,
            base64: (value) =>
                typeof value === 'string' &&
                value.length > 0 &&
                value.length <= 349528 &&
                value.length % 4 === 0 &&
                /^[a-zA-Z0-9+/]+={0,2}$/.test(value) &&
                (value.length / 4) * 3 -
                    (value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0) <=
                    262144,
        },
    },
    commit_change: { required: { changeId: isRequestId } },
};

/** Both endpoints check the allowlist. The browser also validates the live documents and permissions. */
export function areBridgeArgsValid(tool: BridgeTool, args: unknown): boolean {
    if (!isRecord(args) || !Object.hasOwn(argumentsByTool, tool)) return false;
    const { required, optional } = argumentsByTool[tool];
    if (!Object.keys(required).every((key) => Object.hasOwn(args, key)))
        return false;
    for (const [key, value] of Object.entries(args)) {
        const validators = Object.hasOwn(required, key) ? required : optional;
        if (
            !validators ||
            !Object.hasOwn(validators, key) ||
            !validators[key]?.(value)
        )
            return false;
    }
    if (tool === 'create_document') return !(args.packId && args.parentUuid);
    if (tool === 'configure_compendium')
        return args.manageOwnership
            ? Object.keys(args).length === 2
            : Object.keys(args).length > 1;
    if (tool === 'import_item_to_actor')
        return (args.destination === 'armament') === !!args.groupId;
    return true;
}

function parseFrame(text: string): Record<string, unknown> | undefined {
    if (text.length > 512 * 1024) return;
    try {
        const value: unknown = JSON.parse(text);
        if (isRecord(value) && isRequestId(value.id)) return value;
    } catch {
        return;
    }
}

export function parseBridgeRequest(text: string): BridgeRequest | undefined {
    const frame = parseFrame(text);
    if (
        !frame ||
        frame.type !== 'request' ||
        Object.keys(frame).length !== 5 ||
        !isRequestId(frame.id) ||
        typeof frame.expiresAt !== 'number' ||
        !Number.isSafeInteger(frame.expiresAt) ||
        frame.expiresAt <= Date.now() ||
        frame.expiresAt > Date.now() + 60_000 ||
        !isRecord(frame.args)
    )
        return;
    const tool = bridgeTools.find((name) => name === frame.tool);
    if (!tool || !areBridgeArgsValid(tool, frame.args)) return;
    return {
        type: 'request',
        id: frame.id,
        tool,
        args: frame.args,
        expiresAt: frame.expiresAt,
    };
}

export function parseBridgeResponse(text: string): BridgeResponse | undefined {
    const frame = parseFrame(text);
    if (
        !frame ||
        frame.type !== 'response' ||
        !isRequestId(frame.id) ||
        Object.keys(frame).length !== 4
    )
        return;
    if (frame.isOk === true && Object.hasOwn(frame, 'result'))
        return {
            type: 'response',
            id: frame.id,
            isOk: true,
            result: frame.result,
        };
    if (
        frame.isOk === false &&
        typeof frame.error === 'string' &&
        frame.error.length <= 2048
    )
        return {
            type: 'response',
            id: frame.id,
            isOk: false,
            error: frame.error,
        };
}
