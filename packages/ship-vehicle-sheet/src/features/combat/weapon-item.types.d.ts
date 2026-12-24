import { type WeaponKind } from './combat.types.js';

export interface ShipWeaponItemData {
    kind: WeaponKind;
    kg: number;
    crew: number;
    attack: number;
    attackFormula: string;
    damageFormula: string;
    damageType: string;
    normalRange: number;
    longRange: number;
    description: string;
}

export interface OwnedShipWeapon {
    id: string;
    componentId: string;
    name: string;
    img: string;
    definition: ShipWeaponItemData;
}
