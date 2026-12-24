export interface FoundryStatus {
    worldId: string;
    systemId: string;
    foundryVersion: string;
    moduleVersion: string;
}

export interface PairRequest {
    type: 'pair';
    version: 1;
    code: string;
    status: FoundryStatus;
    rememberFor?: string;
}

export interface GrantRequest {
    type: 'resume' | 'revoke';
    version: 1;
    token: string;
    userId: string;
    status: FoundryStatus;
}

export interface PairingGrant {
    token: string;
    expiresAt: number;
}
