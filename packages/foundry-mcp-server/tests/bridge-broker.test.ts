import { readFile } from 'node:fs/promises';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { type WebSocket } from 'ws';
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

describe('BridgeBroker', () => {
    let directory = '';
    afterEach(async () => {
        if (directory) await rm(directory, { recursive: true, force: true });
        directory = '';
    });

    it('requires bridge-ready and correlates a valid response', async () => {
        const broker = new BridgeBroker();
        const { socket, sent } = mockSocket();
        broker.attach(socket);
        await expect(
            broker.request('get_document_types', { documentName: 'Actor' }),
        ).rejects.toThrow('does not support');
        broker.isBridgeFrame('{"type":"bridge-ready","version":1}');
        const result = broker.request('get_document_types', {
            documentName: 'Actor',
        });
        const request = JSON.parse(sent[0]!);
        expect(request.id).toMatch(/^[a-f0-9]{32}$/);
        expect(request.expiresAt).toBeGreaterThan(Date.now());
        broker.isBridgeFrame(
            JSON.stringify({
                type: 'response',
                id: request.id,
                isOk: true,
                result: ['character'],
            }),
        );
        await expect(result).resolves.toEqual(['character']);
        broker.close();
    });

    it('fails pending calls and marks interrupted commits unknown in metadata audit', async () => {
        directory = await mkdtemp(join(tmpdir(), 'foundry-bridge-'));
        const auditPath = join(directory, 'operations.jsonl');
        const broker = new BridgeBroker(auditPath);
        const { socket, sent } = mockSocket();
        broker.attach(socket);
        broker.markReady();
        const preview = broker.request('create_document', {
            documentName: 'Actor',
            data: { name: 'Test' },
        });
        const previewId = JSON.parse(sent[0]!).id;
        broker.isBridgeFrame(
            JSON.stringify({
                type: 'response',
                id: previewId,
                isOk: true,
                result: { changeId: 'a'.repeat(32), preview: { name: 'Test' } },
            }),
        );
        await preview;
        const commit = broker.request('commit_change', {
            changeId: 'a'.repeat(32),
        });
        const commitId = JSON.parse(sent[1]!).id;
        broker.detach(socket);
        await expect(commit).rejects.toThrow('outcome is unknown');
        await broker.flush();
        const lines = (await readFile(auditPath, 'utf8'))
            .trim()
            .split('\n')
            .map((line) => JSON.parse(line));
        expect(
            lines.some(
                (line) =>
                    line.operation === 'create_document' &&
                    line.outcome === 'preview_ready',
            ),
        ).toBe(true);
        expect(
            lines.some(
                (line) =>
                    line.operation === 'create_document' &&
                    line.requestId === commitId &&
                    line.outcome === 'unknown',
            ),
        ).toBe(true);
        expect(JSON.stringify(lines)).not.toContain('Test');
        broker.close();
    });

    it('rejects invalid arguments before sending', async () => {
        const broker = new BridgeBroker();
        const { socket, sent } = mockSocket();
        broker.attach(socket);
        broker.markReady();
        await expect(
            broker.request('get_file', { path: '../secret' }),
        ).rejects.toThrow('Invalid operation arguments');
        expect(sent).toHaveLength(0);
        broker.close();
    });
});
