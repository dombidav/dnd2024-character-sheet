import {
    type DiagnosticEvent,
    type FoundryStatus,
} from '@template/module-common';

export interface ErrorGroup {
    errorId: string;
    severity: DiagnosticEvent['severity'];
    message: string;
    stack: string;
    sources: DiagnosticEvent['source'][];
    count: number;
    firstSeen: number;
    lastSeen: number;
}

export interface DiagnosticRun {
    runId: string;
    status: FoundryStatus;
    startedAt: number;
    endedAt?: number;
    dropped: number;
    isIncomplete: boolean;
    groups: Map<string, ErrorGroup>;
}
