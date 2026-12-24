import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const handlers = vi.hoisted(() => ({
    document: vi.fn(),
    file: vi.fn(),
    template: vi.fn(),
}));
vi.mock('../../../src/features/bridge/documents.ts', () => ({
    handleDocument: handlers.document,
}));
vi.mock('../../../src/features/bridge/files.ts', () => ({
    handleFile: handlers.file,
}));
vi.mock('../../../src/features/bridge/templates.ts', () => ({
    readTemplate: handlers.template,
}));

import {
    attachBridge,
    enableSocketWrites,
} from '../../../src/features/bridge/bridge.ts';
import { parseBridgeRequest } from '@template/module-common';

class MockSocket {
    static OPEN = 1;
    readyState = MockSocket.OPEN;
    listeners = new Map<string, EventListener[]>();
    send = vi.fn();
    addEventListener(
        type: string,
        listener: EventListenerOrEventListenerObject,
    ): void {
        const list = this.listeners.get(type) ?? [];
        list.push(listener as EventListener);
        this.listeners.set(type, list);
    }
    removeEventListener = vi.fn();
    emit(data: string): void {
        const event = Object.assign(new Event('message'), { data });
        for (const listener of this.listeners.get('message') ?? [])
            listener(event);
    }
}

function request(
    id: string,
    tool: string,
    args: Record<string, unknown> = {},
): string {
    return JSON.stringify({
        type: 'request',
        id,
        tool,
        args,
        expiresAt: Date.now() + 30_000,
    });
}

async function flush(): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
    handlers.document.mockReset();
    handlers.file.mockReset();
    handlers.template.mockReset();
    handlers.template.mockReturnValue({
        documentName: 'Actor',
        types: ['character'],
    });
    vi.stubGlobal('game', {
        user: { isGM: true, id: 'gm' },
        world: { id: 'world' },
    });
    vi.stubGlobal('WebSocket', MockSocket);
    vi.stubGlobal('foundry', {
        applications: {
            api: { DialogV2: { confirm: vi.fn().mockResolvedValue(true) } },
        },
    });
});
afterEach(() => vi.unstubAllGlobals());

describe('paired bridge transport', () => {
    it('sends bridge-ready and ignores an expired request with a response', async () => {
        const socket = new MockSocket();
        const stop = attachBridge(socket as unknown as WebSocket);
        expect(socket.send).toHaveBeenCalledWith(
            '{"type":"bridge-ready","version":1}',
        );
        socket.emit(
            JSON.stringify({
                type: 'request',
                id: 'a'.repeat(32),
                tool: 'get_document_types',
                args: { documentName: 'Actor' },
                expiresAt: Date.now() - 1,
            }),
        );
        socket.emit(
            request('9'.repeat(32), 'get_document_types', {
                documentName: 'Actor',
            }),
        );
        await flush();
        expect(socket.send).toHaveBeenLastCalledWith(
            expect.stringContaining('character'),
        );
        expect(handlers.template).toHaveBeenCalledOnce();
        expect(handlers.document).not.toHaveBeenCalled();
        stop();
        expect(socket.removeEventListener).toHaveBeenCalledOnce();
    });

    it('does not dispatch malicious or invalid request fields', async () => {
        const socket = new MockSocket();
        const stop = attachBridge(socket as unknown as WebSocket);
        socket.emit(
            request('b'.repeat(32), 'get_document_types', {
                documentName: 'Actor',
                extra: 'constructor',
            }),
        );
        socket.emit(
            request('c'.repeat(32), 'get_document', {
                uuid: 'Actor.1',
                fields: ['__proto__'],
            }),
        );
        await flush();
        expect(handlers.document).not.toHaveBeenCalled();
        stop();
    });

    it('resets write access on socket cleanup and rechecks a single-use preview on commit', async () => {
        const socket = new MockSocket();
        let isSnapshotCurrent = false;
        const apply = vi.fn(async () => 'changed');
        handlers.document.mockImplementation((_tool, _args, stage) =>
            stage(
                { action: 'mock update' },
                apply,
                () => isSnapshotCurrent,
                true,
            ),
        );
        const stop = attachBridge(socket as unknown as WebSocket);
        enableSocketWrites(socket as unknown as WebSocket);
        const createId = 'd'.repeat(32);
        const createFrame = request(createId, 'create_document', {
            documentName: 'Actor',
            data: { name: 'Test' },
        });
        expect(parseBridgeRequest(createFrame)).toBeDefined();
        socket.emit(createFrame);
        await flush();
        expect(socket.send.mock.calls.at(-1)?.[0]).toContain('changeId');
        const preview = JSON.parse(
            socket.send.mock.calls.at(-1)?.[0] as string,
        ) as { result: { changeId: string } };
        const changeId = preview.result.changeId;
        socket.emit(request('e'.repeat(32), 'commit_change', { changeId }));
        await flush();
        expect(apply).not.toHaveBeenCalled();
        socket.emit(request('f'.repeat(32), 'commit_change', { changeId }));
        await flush();
        expect(apply).not.toHaveBeenCalled();
        isSnapshotCurrent = true;
        const nextId = '1'.repeat(32);
        socket.emit(
            request(nextId, 'create_document', {
                documentName: 'Actor',
                data: { name: 'Test' },
            }),
        );
        await flush();
        const nextPreview = JSON.parse(
            socket.send.mock.calls.at(-1)?.[0] as string,
        ) as { result: { changeId: string } };
        socket.emit(
            request('2'.repeat(32), 'commit_change', {
                changeId: nextPreview.result.changeId,
            }),
        );
        await flush();
        expect(apply).toHaveBeenCalledOnce();
        stop();
        expect(() =>
            enableSocketWrites(socket as unknown as WebSocket),
        ).toThrow('An active GM bridge is required.');
    });

    it('stages and commits a file directory preview only on the originating socket', async () => {
        const socket = new MockSocket();
        const apply = vi.fn(async () => ({ path: 'worlds/world/art' }));
        handlers.file.mockImplementation((_tool, _args, stage) =>
            stage(
                { action: 'create_directory', path: 'worlds/world/art' },
                apply,
            ),
        );
        const stop = attachBridge(socket as unknown as WebSocket);
        enableSocketWrites(socket as unknown as WebSocket);
        socket.emit(
            request('3'.repeat(32), 'create_directory', {
                path: 'worlds/world/art',
            }),
        );
        await flush();
        const response = JSON.parse(
            socket.send.mock.calls.at(-1)?.[0] as string,
        ) as { result: { changeId: string } };
        socket.emit(
            request('4'.repeat(32), 'commit_change', {
                changeId: response.result.changeId,
            }),
        );
        await flush();
        expect(apply).toHaveBeenCalledOnce();
        stop();
    });
});
