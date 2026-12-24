import {
    parseBridgeRequest,
    writeTools,
    type BridgeRequest,
    type BridgeTool,
} from '@template/module-common';
import { handleDocument } from './documents.ts';
import { handleFile } from './files.ts';
import { readTemplate } from './templates.ts';
import { type PendingChange, type SocketState } from './bridge.types.js';

const MAX_PREVIEWS = 8;
const PREVIEW_LIFETIME = 60_000;
const WRITE_LIFETIME = 10 * 60_000;
const socketStates = new WeakMap<WebSocket, SocketState>();

function send(
    socket: WebSocket,
    id: string,
    result: unknown,
    isOk = true,
): void {
    if (socket.readyState !== WebSocket.OPEN) return;
    try {
        const response = isOk
            ? { type: 'response', id, isOk: true, result }
            : {
                  type: 'response',
                  id,
                  isOk: false,
                  error: String(result).slice(0, 2048),
              };
        const text = JSON.stringify(response);
        if (new TextEncoder().encode(text).byteLength <= 512 * 1024)
            socket.send(text);
        else
            socket.send(
                JSON.stringify({
                    type: 'response',
                    id,
                    isOk: false,
                    error: 'Response exceeds the 512 KiB limit.',
                }),
            );
    } catch {
        /* Do not let unsupported Foundry values break the socket. */
    }
}

function stage(
    previews: Map<string, PendingChange>,
    description: Record<string, unknown>,
    apply: () => Promise<unknown>,
    isSnapshotCurrent?: () => boolean | Promise<boolean>,
    needsConfirm = false,
): Record<string, unknown> {
    while (previews.size >= MAX_PREVIEWS) {
        const oldest = previews.keys().next().value;
        if (oldest === undefined) break;
        previews.delete(oldest);
    }
    const changeId = crypto.randomUUID().replaceAll('-', '');
    const expiresAt = Date.now() + PREVIEW_LIFETIME;
    for (const [id, preview] of previews)
        if (preview.expiresAt <= Date.now()) previews.delete(id);
    previews.set(changeId, {
        expiresAt,
        description,
        apply,
        isSnapshotCurrent,
        needsConfirm,
    });
    return { changeId, expiresAt, preview: description };
}

function parseExpiredId(text: string): string | undefined {
    try {
        const frame: unknown = JSON.parse(text);
        if (!frame || typeof frame !== 'object') return;
        const value = frame as Record<string, unknown>;
        return value.type === 'request' &&
            typeof value.id === 'string' &&
            /^[a-f0-9]{32}$/.test(value.id)
            ? value.id
            : undefined;
    } catch {
        return;
    }
}

async function runTool(
    request: BridgeRequest,
    previews: Map<string, PendingChange>,
    assertWrite: () => void,
    assertLive: () => void,
): Promise<unknown> {
    assertLive();
    if (request.expiresAt <= Date.now())
        throw new Error('Request expired before dispatch.');
    const stageChange = (
        description: Record<string, unknown>,
        apply: () => Promise<unknown>,
        isSnapshotCurrent?: () => boolean | Promise<boolean>,
        needsConfirm = false,
    ) => {
        assertLive();
        if (request.expiresAt <= Date.now())
            throw new Error('Request expired before preview was staged.');
        return stage(
            previews,
            description,
            apply,
            isSnapshotCurrent,
            needsConfirm,
        );
    };
    if (
        (writeTools as readonly BridgeTool[]).includes(request.tool) &&
        request.tool !== 'commit_change'
    )
        assertWrite();
    if (request.tool !== 'commit_change') {
        if (
            request.tool === 'get_document_types' ||
            request.tool === 'get_sheet_template'
        )
            return readTemplate(request.tool, request.args);
        if (
            request.tool === 'get_file_capabilities' ||
            request.tool === 'list_files' ||
            request.tool === 'get_file' ||
            request.tool === 'create_directory' ||
            request.tool === 'upload_file'
        )
            return handleFile(
                request.tool,
                request.args,
                (description, apply, needsConfirm) =>
                    stageChange(description, apply, undefined, needsConfirm),
                assertWrite,
            );
        return handleDocument(
            request.tool,
            request.args,
            stageChange,
            assertWrite,
        );
    }

    const changeId = request.args.changeId as string;
    const pending = previews.get(changeId);
    previews.delete(changeId);
    if (!pending || pending.expiresAt <= Date.now())
        throw new Error('Preview expired or already used.');
    assertWrite();
    if (pending.needsConfirm) {
        const isConfirmed = await foundry.applications.api.DialogV2.confirm({
            window: { title: 'Confirm Foundry MCP change' },
            content: `<p>Apply this change?</p><pre>${JSON.stringify(pending.description).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</pre>`,
        });
        if (!isConfirmed) return { committed: false, reason: 'cancelled' };
    }
    if (request.expiresAt <= Date.now() || pending.expiresAt <= Date.now())
        throw new Error('Commit expired while awaiting confirmation.');
    assertWrite();
    if (pending.isSnapshotCurrent && !(await pending.isSnapshotCurrent()))
        throw new Error('Target changed since preview; request a new preview.');
    if (request.expiresAt <= Date.now() || pending.expiresAt <= Date.now())
        throw new Error('Commit expired while rechecking target.');
    assertWrite();
    return { committed: true, result: await pending.apply() };
}

/** Attach bounded request handling to an already paired socket. */
export function attachBridge(socket: WebSocket): () => void {
    const previews = new Map<string, PendingChange>();
    let isActive = true;
    let writesUntil = 0;
    let queue = Promise.resolve();
    const worldId = game.world.id;
    const userId = game.user.id;
    const enableWrites = () => {
        previews.clear();
        writesUntil = Date.now() + WRITE_LIFETIME;
        return writesUntil;
    };
    const assertWrite = () => {
        assertLive();
        if (writesUntil <= Date.now())
            throw new Error(
                'Writes are disabled or the paired GM session changed.',
            );
    };
    const assertLive = () => {
        if (
            !isActive ||
            socket.readyState !== WebSocket.OPEN ||
            !game.user.isGM ||
            game.user.id !== userId ||
            game.world.id !== worldId
        )
            throw new Error('The paired GM session changed.');
    };
    socketStates.set(socket, { previews, enableWrites });
    const listener = (event: MessageEvent) => {
        if (
            !isActive ||
            socket.readyState !== WebSocket.OPEN ||
            !game.user.isGM ||
            typeof event.data !== 'string'
        )
            return;
        const text = event.data as string;
        if (new TextEncoder().encode(text).byteLength > 512 * 1024) {
            const id = parseExpiredId(text);
            if (id)
                send(socket, id, 'Request exceeds the 512 KiB limit.', false);
            return;
        }
        const request = parseBridgeRequest(text);
        if (!request) {
            const id = parseExpiredId(text);
            if (id) send(socket, id, 'Invalid or expired request.', false);
            return;
        }
        queue = queue
            .then(() => runTool(request, previews, assertWrite, assertLive))
            .then(
                (result) => {
                    if (!isActive) return;
                    if (request.expiresAt <= Date.now())
                        send(
                            socket,
                            request.id,
                            'Request expired during execution.',
                            false,
                        );
                    else send(socket, request.id, result);
                },
                (error) => {
                    if (isActive)
                        send(
                            socket,
                            request.id,
                            error instanceof Error
                                ? error.message
                                : 'Request failed.',
                            false,
                        );
                },
            );
    };
    socket.addEventListener('message', listener);
    socket.send(JSON.stringify({ type: 'bridge-ready', version: 1 }));
    return () => {
        isActive = false;
        writesUntil = 0;
        previews.clear();
        socketStates.delete(socket);
        socket.removeEventListener('message', listener);
    };
}

/** Grant this active GM socket a ten minute, memory-only write window. */
export function enableSocketWrites(socket: WebSocket): number {
    const state = socketStates.get(socket);
    if (socket.readyState !== WebSocket.OPEN || !game.user.isGM || !state)
        throw new Error('An active GM bridge is required.');
    return state.enableWrites();
}
