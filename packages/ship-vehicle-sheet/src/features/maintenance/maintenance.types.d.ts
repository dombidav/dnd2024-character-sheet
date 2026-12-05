export interface ShipCrisis {
    id: string;
    name: string;
    detail: string;
    severity: number;
    required: number;
    progress: number;
}

export interface CrewQualityEffect {
    id: string;
    name: string;
    modifier: number;
    expiresDay: number | null;
}

export interface ShipMaintenance {
    fire: number;
    fireProgress: number;
    hasFoughtFire: boolean;
    leaks: { id: string; name: string }[];
    floodRound: number;
    floodEncounterId?: string;
    crises: ShipCrisis[];
    hasCargoRisk: boolean;
    repairDay: number | null;
    repairedComponents: string[];
    qualityEffects: CrewQualityEffect[];
    expenses?: {
        id: string;
        name: string;
        kind: string;
        period: string;
        gp: number;
        isPaid: boolean;
    }[];
}
