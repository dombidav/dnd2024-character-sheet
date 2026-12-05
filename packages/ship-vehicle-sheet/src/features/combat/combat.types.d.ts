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
    stationId: string;
    ammoId: string;
    kind: WeaponKind;
    position: string;
    arc: string;
    attack: number;
    normalRange: number;
    longRange: number;
    payload?: WeaponPayload;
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
}
