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
}
