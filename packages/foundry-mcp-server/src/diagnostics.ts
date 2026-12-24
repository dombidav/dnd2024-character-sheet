import { createHash, randomUUID } from 'node:crypto';
import {
    createWriteStream,
    mkdirSync,
    readdirSync,
    readFileSync,
    statSync,
    unlinkSync,
    type WriteStream,
} from 'node:fs';
import { join } from 'node:path';
import {
    parseDiagnostic,
    type DiagnosticEvent,
    type FoundryStatus,
} from '@template/module-common';
import { type DiagnosticRun } from './diagnostics.types.js';

const retentionMs = 7 * 24 * 60 * 60 * 1000;
const maxRuns = 80;
const maxRunBytes = 256 * 1024;
const maxGroups = 200;
const gapPattern = /^\{"type":"diagnostic-gap","dropped":([1-9]\d{0,6})\}$/;

function fingerprint(event: DiagnosticEvent): string {
    const message = event.message.replace(
        /\b\d{4}-\d\d-\d\dT[\d:.]+Z\b/g,
        '<time>',
    );
    const frame =
        event.stack
            .split('\n')
            .find((line) => /\b(?:modules|systems)\//.test(line)) ?? '';
    const stableFrame = frame
        .replace(/-[\w-]{8,}(?=\.js\b)/g, '')
        .replace(/:\d+:\d+/g, '');
    return createHash('sha256')
        .update(JSON.stringify([message, stableFrame]))
        .digest('hex')
        .slice(0, 20);
}

function addEvent(
    run: DiagnosticRun,
    event: DiagnosticEvent,
    at: number,
): void {
    run.dropped += event.dropped;
    const errorId = fingerprint(event);
    const group = run.groups.get(errorId);
    if (group) {
        group.count++;
        group.lastSeen = at;
        if (event.severity === 'error') group.severity = 'error';
        if (!group.sources.includes(event.source))
            group.sources.push(event.source);
    } else if (run.groups.size < maxGroups) {
        run.groups.set(errorId, {
            errorId,
            severity: event.severity,
            message: event.message,
            stack: event.stack,
            sources: [event.source],
            count: 1,
            firstSeen: at,
            lastSeen: at,
        });
    } else run.dropped++;
}

function restoreRun(path: string, runId: string): DiagnosticRun | undefined {
    const [header, ...lines] = readFileSync(path, 'utf8').trimEnd().split('\n');
    if (!header) return;
    const metadata: unknown = JSON.parse(header);
    if (
        !metadata ||
        typeof metadata !== 'object' ||
        !('startedAt' in metadata) ||
        typeof metadata.startedAt !== 'number' ||
        !('status' in metadata) ||
        !metadata.status ||
        typeof metadata.status !== 'object'
    )
        return;
    const status = metadata.status;
    if (
        !('worldId' in status) ||
        typeof status.worldId !== 'string' ||
        !('systemId' in status) ||
        typeof status.systemId !== 'string' ||
        !('foundryVersion' in status) ||
        typeof status.foundryVersion !== 'string' ||
        !('moduleVersion' in status) ||
        typeof status.moduleVersion !== 'string'
    )
        return;
    const run: DiagnosticRun = {
        runId,
        startedAt: metadata.startedAt,
        isIncomplete: true,
        dropped: 0,
        status: {
            worldId: status.worldId,
            systemId: status.systemId,
            foundryVersion: status.foundryVersion,
            moduleVersion: status.moduleVersion,
        },
        groups: new Map(),
    };
    for (const line of lines) {
        const separator = line.indexOf(' ');
        const at = Number(line.slice(0, separator));
        if (separator < 1 || !Number.isSafeInteger(at)) break;
        const payload = line.slice(separator + 1);
        if (payload === 'end') {
            run.endedAt = at;
            run.isIncomplete = false;
            break;
        }
        const gap = gapPattern.exec(payload);
        if (gap) {
            run.dropped += Number(gap[1]);
            continue;
        }
        const event = parseDiagnostic(payload);
        if (!event) break;
        addEvent(run, event, at);
    }
    return run;
}

/** One writer per paired browser. Historical records are loaded once, not per MCP request. */
export class DiagnosticStore {
    readonly runs = new Map<string, DiagnosticRun>();
    active?: DiagnosticRun;
    private writer?: WriteStream;
    private readonly pending = new Set<Promise<void>>();
    private bytes = 0;

    constructor(private readonly directory: string) {
        mkdirSync(directory, { recursive: true, mode: 0o700 });
        const files = readdirSync(directory, { withFileTypes: true })
            .filter(
                (file) =>
                    file.isFile() && /^[a-f0-9-]{36}\.jsonl$/.test(file.name),
            )
            .map((file) => ({
                name: file.name,
                stat: statSync(join(directory, file.name)),
            }))
            .sort((a, b) => a.stat.mtimeMs - b.stat.mtimeMs);
        for (const { name, stat } of files) {
            const path = join(directory, name);
            if (stat.size > maxRunBytes) continue;
            try {
                const run = restoreRun(path, name.slice(0, -6));
                if (run) this.runs.set(run.runId, run);
            } catch {
                // A damaged history file must not prevent a new pairing.
            }
        }
        this.prune();
    }

    private prune(): void {
        const cutoff = Date.now() - retentionMs;
        for (const [id, run] of this.runs) {
            if (
                run === this.active ||
                (this.runs.size < maxRuns && run.startedAt >= cutoff)
            )
                continue;
            unlinkSync(join(this.directory, `${id}.jsonl`));
            this.runs.delete(id);
        }
    }

    start(status: FoundryStatus): void {
        this.finish();
        this.prune();
        const runId = randomUUID();
        const startedAt = Date.now();
        const run: DiagnosticRun = {
            runId,
            startedAt,
            status,
            dropped: 0,
            isIncomplete: false,
            groups: new Map(),
        };
        this.runs.set(runId, run);
        this.active = run;
        this.bytes = 0;
        const writer = createWriteStream(
            join(this.directory, `${runId}.jsonl`),
            { flags: 'wx', mode: 0o600 },
        );
        writer.on('error', () => {
            run.isIncomplete = true;
        });
        const closed = new Promise<void>((resolve) =>
            writer.once('close', resolve),
        );
        this.pending.add(closed);
        void closed.then(() => this.pending.delete(closed));
        this.writer = writer;
        this.write(JSON.stringify({ startedAt, status }) + '\n');
    }

    private write(line: string): void {
        if (!this.writer || !this.active || this.active.isIncomplete) return;
        const size = Buffer.byteLength(line);
        if (
            this.bytes + size > maxRunBytes ||
            this.writer.writableLength > 64 * 1024
        ) {
            this.active.isIncomplete = true;
            return;
        }
        this.bytes += size;
        this.writer.write(line);
    }

    isMessageAccepted(text: string): boolean {
        if (!this.active) return false;
        const gap = gapPattern.exec(text);
        if (gap) {
            if (Number(gap[1]) > 1_000_000) return false;
            this.active.dropped += Number(gap[1]);
            this.write(`${Date.now()} ${text}\n`);
            return true;
        }
        const event = parseDiagnostic(text);
        if (!event) return false;
        this.record(event);
        return true;
    }

    record(event: DiagnosticEvent): void {
        if (!this.active) return;
        const at = Date.now();
        addEvent(this.active, event, at);
        this.write(`${at} ${JSON.stringify(event)}\n`);
    }

    finish(): void {
        if (!this.active) return;
        this.active.endedAt = Date.now();
        this.write(`${this.active.endedAt} end\n`);
        this.writer?.end();
        this.writer = undefined;
        this.active = undefined;
    }

    async flush(): Promise<void> {
        await Promise.all(this.pending);
    }
}
