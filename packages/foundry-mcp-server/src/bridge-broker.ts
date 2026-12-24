import { randomBytes } from 'node:crypto';
import { mkdirSync, statSync } from 'node:fs';
import { appendFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
    bridgeTools,
    parseBridgeResponse,
    areBridgeArgsValid,
    writeTools,
    type BridgeRequest,
    type BridgeTool,
} from '@template/module-common';
import { type WebSocket } from 'ws';
import { type PendingRequest } from './bridge-broker.types.js';

const maxPending = 64;
const requestTimeoutMs = 30_000;
const maxAuditBytes = 256 * 1024;

/** Correlates bounded MCP calls with the currently paired Foundry browser. */
export class BridgeBroker {
    private socket?: WebSocket;
    private isReady = false;
    private readonly pending = new Map<string, PendingRequest>();
    private readonly staged = new Map<
        string,
        { operation: BridgeTool; target: string }
    >();
    private auditSize = 0;
    private auditQueue: Promise<void> = Promise.resolve();

    constructor(private readonly auditPath?: string) {
        if (auditPath) {
            mkdirSync(join(auditPath, '..'), { recursive: true, mode: 0o700 });
            this.auditSize =
                statSync(auditPath, { throwIfNoEntry: false })?.size ?? 0;
        }
    }

    /** Attach a paired browser and clear all calls belonging to the prior socket. */
    attach(socket: WebSocket): void {
        this.failPending('Foundry bridge disconnected.');
        this.staged.clear();
        this.socket = socket;
        this.isReady = false;
    }

    /** Mark the browser bridge ready after its diagnostics startup message. */
    markReady(): void {
        if (this.socket?.readyState === 1) this.isReady = true;
    }

    /** Route one bridge frame to readiness or its correlated MCP request. */
    isBridgeFrame(text: string): boolean {
        if (text === '{"type":"bridge-ready","version":1}') {
            this.markReady();
            return true;
        }
        // Diagnostic traffic is much more frequent than requests. Skip decoding
        // it twice by recognizing the response envelope emitted by the browser.
        if (!text.startsWith('{"type":"response",')) return false;
        const response = parseBridgeResponse(text);
        if (!response) return false;
        const pending = this.pending.get(response.id);
        if (!pending) return true;
        clearTimeout(pending.timeout);
        this.pending.delete(response.id);
        const outcome = response.isOk
            ? this.outcome(pending.tool, response.result)
            : 'error';
        this.audit(
            pending.auditOperation,
            pending.target,
            outcome,
            response.id,
            pending.startedAt,
        );
        if (pending.changeId) this.staged.delete(pending.changeId);
        if (response.isOk) {
            if (
                pending.tool !== 'commit_change' &&
                writeTools.includes(pending.tool) &&
                response.result &&
                typeof response.result === 'object' &&
                'changeId' in response.result &&
                typeof response.result.changeId === 'string'
            ) {
                this.staged.set(response.result.changeId, {
                    operation: pending.tool,
                    target: pending.target,
                });
                if (this.staged.size > 100)
                    this.staged.delete(this.staged.keys().next().value!);
            }
            pending.resolve(response.result);
        } else pending.reject(new Error(response.error));
        return true;
    }

    /** Reject outstanding calls when the browser socket closes. */
    detach(socket: WebSocket): void {
        if (this.socket !== socket) return;
        this.socket = undefined;
        this.isReady = false;
        this.failPending('Foundry bridge disconnected.');
        this.staged.clear();
    }

    /** Send a validated operation or report that the paired browser lacks support. */
    request(tool: BridgeTool, args: Record<string, unknown>): Promise<unknown> {
        const socket = this.socket;
        if (!socket || socket.readyState !== 1)
            return Promise.reject(new Error('Foundry is not connected.'));
        if (!this.isReady)
            return Promise.reject(
                new Error(
                    'The paired browser does not support bridge operations.',
                ),
            );
        if (!bridgeTools.includes(tool) || !areBridgeArgsValid(tool, args))
            return Promise.reject(new Error('Invalid operation arguments.'));
        if (this.pending.size >= maxPending)
            return Promise.reject(
                new Error('Too many Foundry requests are pending.'),
            );

        const id = randomBytes(16).toString('hex');
        const startedAt = Date.now();
        const staged =
            tool === 'commit_change'
                ? this.staged.get(String(args.changeId))
                : undefined;
        const target = staged?.target ?? targetFor(tool, args);
        const auditOperation = staged?.operation ?? tool;
        const request: BridgeRequest = {
            type: 'request',
            id,
            tool,
            args,
            expiresAt: startedAt + requestTimeoutMs,
        };
        const frame = JSON.stringify(request);
        if (Buffer.byteLength(frame) > 512 * 1024)
            return Promise.reject(
                new Error('Foundry request exceeds the bridge payload limit.'),
            );
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                this.pending.delete(id);
                const outcome =
                    tool === 'commit_change' ? 'unknown' : 'timeout';
                this.audit(auditOperation, target, outcome, id, startedAt);
                reject(
                    new Error(
                        tool === 'commit_change'
                            ? 'Commit timed out; its outcome is unknown. Check Foundry before retrying.'
                            : 'Foundry request timed out.',
                    ),
                );
            }, requestTimeoutMs);
            this.pending.set(id, {
                resolve,
                reject,
                timeout,
                tool,
                startedAt,
                auditOperation,
                target,
                changeId:
                    typeof args.changeId === 'string'
                        ? args.changeId
                        : undefined,
            });
            this.audit(auditOperation, target, 'started', id, startedAt);
            try {
                socket.send(frame, (error) => {
                    if (!error) return;
                    const item = this.pending.get(id);
                    if (!item) return;
                    clearTimeout(item.timeout);
                    this.pending.delete(id);
                    this.audit(
                        auditOperation,
                        target,
                        'send_error',
                        id,
                        startedAt,
                    );
                    reject(new Error('Could not send request to Foundry.'));
                });
            } catch {
                clearTimeout(timeout);
                this.pending.delete(id);
                this.audit(auditOperation, target, 'send_error', id, startedAt);
                reject(new Error('Could not send request to Foundry.'));
            }
        });
    }

    /** Reject every outstanding call and release timers during server shutdown. */
    close(): void {
        this.isReady = false;
        this.socket = undefined;
        this.failPending('Foundry MCP server is shutting down.');
        this.staged.clear();
    }

    /** Wait until queued audit metadata has been written. */
    async flush(): Promise<void> {
        await this.auditQueue;
    }

    private failPending(message: string): void {
        for (const [id, pending] of this.pending) {
            clearTimeout(pending.timeout);
            const isCommit = pending.tool === 'commit_change';
            this.audit(
                pending.auditOperation,
                pending.target,
                isCommit ? 'unknown' : 'disconnected',
                id,
                pending.startedAt,
            );
            pending.reject(
                new Error(
                    isCommit
                        ? 'Commit was interrupted; its outcome is unknown. Check Foundry before retrying.'
                        : message,
                ),
            );
        }
        this.pending.clear();
    }

    private outcome(tool: BridgeTool, result: unknown): string {
        if (tool !== 'commit_change') return 'preview_ready';
        if (!result || typeof result !== 'object' || !('committed' in result))
            return 'unknown';
        if (result.committed === false) return 'not_committed';
        if (
            'result' in result &&
            result.result &&
            typeof result.result === 'object' &&
            'status' in result.result &&
            result.result.status === 'partial'
        )
            return 'partial';
        return result.committed === true ? 'committed' : 'unknown';
    }

    private audit(
        operation: BridgeTool,
        target: string,
        outcome: string,
        requestId: string,
        startedAt: number,
    ): void {
        if (!this.auditPath || !writeTools.includes(operation)) return;
        const record =
            JSON.stringify({
                operation,
                target,
                requestId,
                outcome,
                startedAt,
                at: Date.now(),
            }) + '\n';
        const size = Buffer.byteLength(record);
        this.auditQueue = this.auditQueue.then(async () => {
            if (this.auditSize + size > maxAuditBytes) {
                await writeFile(this.auditPath!, '', { mode: 0o600 }).catch(
                    () => undefined,
                );
                this.auditSize = 0;
            }
            await appendFile(this.auditPath!, record, { mode: 0o600 }).catch(
                () => undefined,
            );
            this.auditSize += size;
        });
    }
}

function targetFor(tool: BridgeTool, args: Record<string, unknown>): string {
    for (const key of [
        'uuid',
        'actorUuid',
        'packId',
        'path',
        'documentName',
        'entryId',
    ]) {
        const value = args[key];
        if (typeof value === 'string' && value) return value.slice(0, 512);
    }
    return tool;
}
