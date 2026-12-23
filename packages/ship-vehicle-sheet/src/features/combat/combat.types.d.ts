export type ShipAction =
    'move' | 'cannons' | 'ballistas' | 'damage-control' | 'reassign';
export type WeaponKind = 'Cannon' | 'Ballista';
export type WeaponPayload =
    | 'Standard'
    | 'Chain Shot'
    | 'Grapeshot'
    | 'Incendiary Bolt'
    | 'Grappling Bolt';

export interface ShipWeapon {
    componentId: string;
    /** Legacy station assignment used only when migrating weapons into groups. */
    stationId?: string;
    ammoId: string;
    kind: WeaponKind;
    position: string;
    arc: string;
    attack: number;
    normalRange: number;
    longRange: number;
    payload?: WeaponPayload;
    crew?: number;
    attackFormula?: string;
    damageFormula?: string;
    damageType?: string;
    ammunition?: WeaponAmmo[];
}

export interface WeaponAmmo {
    cargoId: string;
    payload: WeaponPayload;
    damageFormula?: string;
}

export interface ShotDamage {
    label: string;
    formula: string;
}

export interface WeaponShot {
    id: string;
    componentId: string;
    stationId: string;
    kind: WeaponKind;
    crew: number;
    name: string;
    ammo: string;
    attackFormula: string;
    damageOptions: ShotDamage[];
    damageType: string;
    note: string;
    attackTotal: number | null;
    damageTotal: number | null;
}

export interface ShipCombat {
    turn: number;
    isOpen: boolean;
    used: ShipAction[];
    windSpeed: number;
    turningDistance: number;
    heading: number;
    sinceTurn: number;
    moved: number;
    diagonals: number;
    turns: number;
    moveSpeed: number;
    weapons: ShipWeapon[];
    shots?: WeaponShot[];
}
