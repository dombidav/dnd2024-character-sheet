import { MODULE_ID } from '../../module-id.ts';
import { migrateArmamentGroups } from '../combat/armament-state.ts';
import { type SailorRoster, type ShipState } from './ship.types.js';

export const SHIP_SUBTYPE = `${MODULE_ID}.ship`;
export const MAX_BASE_CREW_QUALITY = 10;

export function migrateCrewQuality(source: Record<string, unknown>): void {
    if (typeof source.baseQuality !== 'number') return;
    source.loyalty ??= source.baseQuality;
    source.skill ??= source.baseQuality;
    delete source.baseQuality;
}

export function migrateSailorRoster(source: Record<string, unknown>): void {
    if (!Array.isArray(source.sailors)) return;
    const roster: SailorRoster = { count: 0, incapacitated: 0 };
    for (const group of source.sailors as unknown[]) {
        if (
            !group ||
            typeof group !== 'object' ||
            !('count' in group) ||
            typeof group.count !== 'number'
        )
            continue;
        roster.count += group.count;
        if ('incapacitated' in group && typeof group.incapacitated === 'number')
            roster.incapacitated += Math.min(group.count, group.incapacitated);
    }
    source.sailors = roster;
}

export function registerShipModel(): void {
    const { ArrayField, NumberField, ObjectField, SchemaField, StringField } =
        foundry.data.fields;
    const text = (initial = '') =>
        new StringField({ required: true, nullable: false, initial });
    const quantity = (
        initial = 0,
        isInteger = false,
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
    const receipt = () =>
        new SchemaField({
            id: text(),
            at: quantity(0, true, 0, Number.MAX_SAFE_INTEGER),
            user: text(),
            scope: text(),
            previous: text(),
            summary: text(),
            detail: text(),
        });
    const optionalDay = () =>
        new NumberField<number, number, true, true, true>({
            required: true,
            nullable: true,
            initial: null,
            integer: true,
        });

    class ShipModel extends foundry.abstract.TypeDataModel<
        foundry.documents.Actor,
        ReturnType<typeof shipSchema>
    > {
        static override defineSchema() {
            return shipSchema();
        }

        static override migrateData(source: Record<string, unknown>) {
            migrateSailorRoster(source);
            migrateCrewQuality(source);
            migrateArmamentGroups(source);
            return super.migrateData(source);
        }

        // D&D5e writes levels here during Active Effect preparation.
        conditions: Record<string, number> = {};

        override prepareBaseData(): void {
            super.prepareBaseData();
            this.conditions = {};
        }
    }

    function shipSchema() {
        return {
            // D&D5e can inspect source attributes when a selected token receives chat damage.
            // Hull stats stay separate from the creature HP workflow.
            attributes: new ObjectField({
                required: true,
                nullable: false,
                initial: {},
            }),
            kind: text('Sailing ship'),
            captain: text(),
            lengthFt: quantity(),
            beamFt: quantity(),
            heightFt: quantity(),
            capacityKg: quantity(),
            treasury: new SchemaField({
                cp: quantity(0, true, 0, Number.MAX_SAFE_INTEGER),
                sp: quantity(0, true, 0, Number.MAX_SAFE_INTEGER),
                gp: quantity(0, true, 0, Number.MAX_SAFE_INTEGER),
                pp: quantity(0, true, 0, Number.MAX_SAFE_INTEGER),
            }),
            loyalty: quantity(
                0,
                true,
                -MAX_BASE_CREW_QUALITY,
                MAX_BASE_CREW_QUALITY,
            ),
            skill: quantity(
                0,
                true,
                -MAX_BASE_CREW_QUALITY,
                MAX_BASE_CREW_QUALITY,
            ),
            floodingLevel: quantity(0, true),
            components: new ArrayField(
                new SchemaField({
                    id: text(),
                    name: text(),
                    hp: quantity(0, true),
                    maxHp: quantity(0, true),
                    ac: quantity(0, true),
                    dt: quantity(0, true),
                    kg: quantity(),
                    armamentType: text(),
                    groupId: text(),
                    stationId: text(),
                }),
                {
                    initial: [
                        {
                            id: 'hull',
                            name: 'Hull',
                            hp: 0,
                            maxHp: 0,
                            ac: 0,
                            dt: 0,
                            kg: 0,
                            armamentType: '',
                            groupId: '',
                            stationId: '',
                        },
                        {
                            id: 'sails',
                            name: 'Sails',
                            hp: 0,
                            maxHp: 0,
                            ac: 0,
                            dt: 0,
                            kg: 0,
                            armamentType: '',
                            groupId: '',
                            stationId: '',
                        },
                        {
                            id: 'helm',
                            name: 'Helm',
                            hp: 0,
                            maxHp: 0,
                            ac: 0,
                            dt: 0,
                            kg: 0,
                            armamentType: '',
                            groupId: '',
                            stationId: '',
                        },
                    ],
                },
            ),
            sailors: new SchemaField({
                count: quantity(0, true, 0, Number.MAX_SAFE_INTEGER),
                incapacitated: quantity(0, true, 0, Number.MAX_SAFE_INTEGER),
            }),
            officers: new ArrayField(
                new SchemaField({
                    id: text(),
                    name: text(),
                    actorId: text(),
                    role: text(),
                    specialty: text(),
                    stationId: text(),
                }),
            ),
            stations: new ArrayField(
                new SchemaField({
                    id: text(),
                    name: text(),
                    required: quantity(0, true),
                    assigned: quantity(0, true),
                }),
                {
                    initial: [
                        {
                            id: 'sails',
                            name: 'Sails',
                            required: 6,
                            assigned: 0,
                        },
                        {
                            id: 'helm',
                            name: 'Helm',
                            required: 2,
                            assigned: 0,
                        },
                    ],
                },
            ),
            cargo: new ArrayField(
                new SchemaField({
                    id: text(),
                    name: text(),
                    category: text('Goods'),
                    quantity: quantity(1),
                    unit: text('units'),
                    kgPerUnit: quantity(),
                    note: text(),
                }),
            ),
            passengers: new ArrayField(
                new SchemaField({
                    id: text(),
                    name: text(),
                    count: quantity(1, true),
                    kgTotal: quantity(),
                    destination: text(),
                }),
            ),
            rations: new ArrayField(
                new SchemaField({
                    id: text(),
                    name: text(),
                    portions: quantity(1, true),
                    kgPerPortion: quantity(0, false, 0, 1e18),
                    stockedDay: quantity(
                        0,
                        true,
                        -Number.MAX_SAFE_INTEGER,
                        Number.MAX_SAFE_INTEGER,
                    ),
                    expiresDay: optionalDay(),
                    costGp: quantity(),
                }),
            ),
            rationSettledDay: optionalDay(),
            voyage: new ObjectField({
                required: true,
                nullable: true,
                initial: null,
            }),
            combat: new ObjectField({
                required: true,
                nullable: true,
                initial: null,
            }),
            maintenance: new ObjectField({
                required: true,
                nullable: true,
                initial: null,
            }),
            revisions: new SchemaField({
                ship: text(),
                crew: text(),
                cargo: text(),
                rations: text(),
                voyage: text(),
                combat: text(),
                maintenance: text(),
                note: text(),
            }),
            recent: new ArrayField(receipt()),
        };
    }

    CONFIG.Actor.dataModels[SHIP_SUBTYPE] = ShipModel;
}

export function getShipState(actor: foundry.documents.Actor): ShipState {
    if (actor.type !== SHIP_SUBTYPE) throw new Error('Expected a Ship Actor.');
    // Foundry selects system data by the subtype we registered at init.
    return actor.system as unknown as ShipState;
}
