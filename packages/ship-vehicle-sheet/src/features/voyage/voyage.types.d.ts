export type VoyagePace = 'Careful' | 'Normal' | 'Fast';
export type RouteDanger = 'Normal' | 'Dangerous' | 'Extreme';

export interface VoyagePlan {
    origin: string;
    destination: string;
    distance: number;
    speed: number;
    multiplier: number;
    pace: VoyagePace;
    danger: RouteDanger;
    dcAdjustment: number;
    checkOverride: number;
    seaInterval: number;
    navigatorId: string;
    survival: number;
    bonus: number;
    description: string;
    legs?: { name: string; distance: number }[];
}

export interface SeaCondition {
    die: number;
    rolledAt: number;
}

export interface NavigationResult {
    die: number;
    survival: number;
    quality: number;
    bonus: number;
    contribution: number;
    dc: number;
    total: number;
    margin: number;
    outcome: string;
    consequence: string | null;
}

export interface Voyage {
    plan: VoyagePlan;
    phase: 'draft' | 'active' | 'paused' | 'closed';
    startedAt: number | null;
    endedAt: number | null;
    sea: SeaCondition | null;
    checks: NavigationResult[];
    isCheckRequested: boolean;
    delay: number;
    originalDays?: number;
}
