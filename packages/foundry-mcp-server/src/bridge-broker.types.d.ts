import { type BridgeTool } from '@template/module-common';

/** One outstanding browser request and its metadata-only audit context. */
export interface PendingRequest {
    resolve: (value: unknown) => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
    tool: BridgeTool;
    startedAt: number;
    auditOperation: BridgeTool;
    target: string;
    changeId?: string;
}
