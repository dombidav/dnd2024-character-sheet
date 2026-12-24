export interface PendingChange {
    expiresAt: number;
    description: Record<string, unknown>;
    apply: () => Promise<unknown>;
    isSnapshotCurrent?: () => boolean | Promise<boolean>;
    needsConfirm: boolean;
}

export interface SocketState {
    previews: Map<string, PendingChange>;
    enableWrites: () => number;
}
