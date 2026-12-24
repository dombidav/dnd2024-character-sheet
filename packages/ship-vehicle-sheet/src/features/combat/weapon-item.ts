import { MODULE_ID } from '../../module-id.ts';
import { type ShipWeapon } from './combat.types.js';
import {
    type ShipWeaponItemData,
    type OwnedShipWeapon,
} from './weapon-item.types.js';

export const SHIP_WEAPON_TYPE = `${MODULE_ID}.ship-weapon`;

export const weaponPresets = {
    Cannon: {
        kind: 'Cannon',
        kg: 1000,
        crew: 2,
        attack: 4,
        attackFormula: '1d20',
        damageFormula: '4d10',
        damageType: 'Bludgeoning',
        normalRange: 300,
        longRange: 1200,
        description: '',
    },
    Ballista: {
        kind: 'Ballista',
        kg: 200,
        crew: 2,
        attack: 4,
        attackFormula: '1d20',
        damageFormula: '2d10',
        damageType: 'Piercing',
        normalRange: 120,
        longRange: 480,
        description: '',
    },
} as const satisfies Record<string, ShipWeaponItemData>;

export function registerShipWeaponModel(): void {
    const { NumberField, StringField } = foundry.data.fields;
    const text = (initial = '') =>
        new StringField({ required: true, nullable: false, initial });
    const quantity = (
        initial: number,
        isInteger = true,
        min = 0,
        max = 1_000_000_000,
    ) =>
        new NumberField<number, number, true, false, true>({
            required: true,
            nullable: false,
            initial,
            min,
            max,
            integer: isInteger,
        });
    class ShipWeaponModel extends foundry.abstract.TypeDataModel<
        foundry.documents.Item,
        ReturnType<typeof schema>
    > {
        // D&D5e Item5e checks the modeled set for concentration even for custom types.
        readonly validProperties = new Set<string>();

        static override defineSchema() {
            return schema();
        }
        static override validateJoint(data: Record<string, unknown>): void {
            if (
                typeof data.normalRange === 'number' &&
                typeof data.longRange === 'number' &&
                data.normalRange > data.longRange
            )
                throw new Error('Normal range must not exceed long range.');
            for (const key of ['attackFormula', 'damageFormula']) {
                const expression = data[key];
                if (
                    typeof expression === 'string' &&
                    (!expression || !foundry.dice.Roll.validate(expression))
                )
                    throw new Error(
                        `Invalid Foundry roll formula: ${expression}.`,
                    );
            }
        }
    }
    function schema() {
        const preset = weaponPresets.Cannon;
        return {
            kind: new StringField({
                required: true,
                nullable: false,
                choices: ['Cannon', 'Ballista'],
                initial: 'Cannon',
            }),
            kg: quantity(preset.kg, false),
            crew: quantity(preset.crew, true, 1),
            attack: quantity(preset.attack, true, -100, 100),
            attackFormula: text(preset.attackFormula),
            damageFormula: text(preset.damageFormula),
            damageType: text(preset.damageType),
            normalRange: quantity(preset.normalRange),
            longRange: quantity(preset.longRange),
            description: text(),
        };
    }
    CONFIG.Item.dataModels[SHIP_WEAPON_TYPE] = ShipWeaponModel;
}

export function getWeaponItemData(
    item: Pick<foundry.documents.Item, 'type' | 'system'>,
): ShipWeaponItemData {
    if (item.type !== SHIP_WEAPON_TYPE)
        throw new Error('Only Ship Weapon items can be mounted.');
    // Foundry selects the system data model from the registered Item subtype.
    const {
        kind,
        kg,
        crew,
        attack,
        attackFormula,
        damageFormula,
        damageType,
        normalRange,
        longRange,
        description,
    } = item.system as unknown as ShipWeaponItemData;
    return {
        kind,
        kg,
        crew,
        attack,
        attackFormula,
        damageFormula,
        damageType,
        normalRange,
        longRange,
        description,
    };
}

export function getOwnedWeapon(
    item: Pick<
        foundry.documents.Item,
        'id' | 'type' | 'name' | 'img' | 'system' | 'getFlag'
    >,
): OwnedShipWeapon {
    if (!item.id) throw new Error('The weapon item has no document ID.');
    const legacy = item.getFlag(MODULE_ID, 'legacyComponentId');
    return {
        id: item.id,
        componentId: typeof legacy === 'string' ? legacy : item.id,
        name: item.name ?? 'Ship Weapon',
        img: item.img ?? 'icons/svg/item-bag.svg',
        definition: getWeaponItemData(item),
    };
}

export function installedWeapon(
    item: OwnedShipWeapon,
    previous?: ShipWeapon,
): ShipWeapon {
    const {
        kind,
        crew,
        attack,
        attackFormula,
        damageFormula,
        damageType,
        normalRange,
        longRange,
    } = item.definition;
    return {
        componentId: item.componentId,
        kind,
        crew,
        attack,
        attackFormula,
        damageFormula,
        damageType,
        normalRange,
        longRange,
        position: previous?.position ?? '',
        arc: previous?.arc ?? '',
        ammoId: previous?.kind === kind ? previous.ammoId : '',
        payload: previous?.kind === kind ? previous.payload : undefined,
        ammunition: previous?.kind === kind ? previous.ammunition : undefined,
    };
}
