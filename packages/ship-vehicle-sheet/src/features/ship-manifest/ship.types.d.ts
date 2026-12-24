import { type RationBatch } from '../rations/rations.types.js';
import { type Voyage } from '../voyage/voyage.types.js';
import { type ShipCombat } from '../combat/combat.types.js';
import { type OwnedShipWeapon } from '../combat/weapon-item.types.js';
import { type ShipMaintenance } from '../maintenance/maintenance.types.js';
import { type ShipLogCorrection } from './ship-undo.types.js';

export type ShipView =
    | 'overview'
    | 'crew'
    | 'cargo'
    | 'rations'
    | 'combat'
    | 'maintenance'
    | 'voyage'
    | 'log';
export type ShipScope =
    | 'ship'
    | 'crew'
    | 'cargo'
    | 'rations'
    | 'combat'
    | 'maintenance'
    | 'voyage'
    | 'note';
export type ShipSection =
    'components' | 'officers' | 'stations' | 'cargo' | 'passengers';

export interface ShipComponent {
    id: string;
    name: string;
    hp: number;
    maxHp: number;
    ac: number;
    dt: number;
    kg: number;
    armamentType?: '' | 'weapon' | 'group';
    groupId?: string;
    stationId?: string;
    itemId?: string;
}

export interface SailorRoster {
    count: number;
    incapacitated: number;
}

export interface ShipOfficer {
    id: string;
    name: string;
    actorId: string;
    role: string;
    specialty: string;
    stationId: string;
}

export interface ShipStation {
    id: string;
    name: string;
    required: number;
    assigned: number;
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
    corrections?: ShipLogCorrection[];
}

export interface ShipTreasury {
    cp: number;
    sp: number;
    gp: number;
    pp: number;
}

export interface ShipState {
    kind: string;
    captain: string;
    lengthFt: number;
    beamFt: number;
    heightFt: number;
    capacityKg: number;
    treasury: ShipTreasury;
    loyalty: number;
    skill: number;
    floodingLevel: number;
    components: ShipComponent[];
    sailors: SailorRoster;
    officers: ShipOfficer[];
    stations: ShipStation[];
    cargo: ShipCargo[];
    passengers: ShipPassengers[];
    rations: RationBatch[];
    rationSettledDay: number | null;
    voyage: Voyage | null;
    combat: ShipCombat | null;
    maintenance: ShipMaintenance | null;
    revisions: Record<ShipScope, string>;
    recent: ShipReceipt[];
    weaponItems?: OwnedShipWeapon[];
}

export interface ShipChange {
    scope: ShipScope;
    watched: readonly ShipScope[];
    summary: string;
    detail: string;
    update: Record<string, unknown>;
    isGmOnly?: boolean;
    relatedScopes?: readonly ShipScope[];
    undoOf?: string;
    revertOf?: string;
    afterCommit?: () => Promise<unknown>;
}

export interface FieldChoice {
    value: string;
    label: string;
}

export interface EditorField {
    name: string;
    label: string;
    value: string | number;
    kind?: 'text' | 'decimal' | 'integer' | 'select' | 'textarea';
    suggestions?: readonly string[];
    min?: number;
    max?: number;
    length?: number;
    isRequired?: boolean;
    choices?: readonly FieldChoice[];
}
export type ShipApplication = InstanceType<
    typeof foundry.applications.api.ApplicationV2
>;
