export type ShipView = 'overview' | 'crew' | 'cargo' | 'log';
export type ShipScope = 'ship' | 'crew' | 'cargo' | 'note';
export type ShipSection =
    'components' | 'sailors' | 'officers' | 'stations' | 'cargo' | 'passengers';

export interface ShipComponent {
    id: string;
    name: string;
    hp: number;
    maxHp: number;
    ac: number;
    dt: number;
    kg: number;
}

export interface SailorGroup {
    id: string;
    name: string;
    count: number;
    incapacitated: number;
    kgPerSailor: number;
}

export interface ShipOfficer {
    id: string;
    name: string;
    actorId: string;
    role: string;
    specialty: string;
    stationId: string;
    kg: number;
}

export interface ShipStation {
    id: string;
    name: string;
    required: number;
    assigned: number;
    preset: number;
}

export interface ShipCargo {
    id: string;
    name: string;
    category: string;
    quantity: number;
    unit: string;
    kgPerUnit: number;
    note: string;
}

export interface ShipPassengers {
    id: string;
    name: string;
    count: number;
    kgTotal: number;
    destination: string;
}

export interface ShipReceipt {
    id: string;
    at: number;
    user: string;
    scope: ShipScope;
    previous: string;
    summary: string;
    detail: string;
}

export interface ShipState {
    kind: string;
    captain: string;
    capacityKg: number;
    baseQuality: number;
    components: ShipComponent[];
    sailors: SailorGroup[];
    officers: ShipOfficer[];
    stations: ShipStation[];
    cargo: ShipCargo[];
    passengers: ShipPassengers[];
    revisions: Record<ShipScope, string>;
    recent: ShipReceipt[];
}

export interface ShipChange {
    scope: ShipScope;
    watched: readonly ShipScope[];
    summary: string;
    detail: string;
    update: Record<string, unknown>;
}

export interface FieldChoice {
    value: string;
    label: string;
}

export interface EditorField {
    name: string;
    label: string;
    value: string | number;
    kind?: 'text' | 'decimal' | 'integer' | 'select';
    min?: number;
    max?: number;
    length?: number;
    isRequired?: boolean;
    choices?: readonly FieldChoice[];
}
