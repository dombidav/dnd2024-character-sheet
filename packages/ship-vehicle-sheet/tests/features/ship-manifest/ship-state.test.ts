import { describe, expect, it } from 'vitest';
import {
    baseCrewQuality,
    crewQualityRatings,
    crewTotals,
    loadBreakdown,
    loadTotals,
    logPage,
    resolveShipHp,
    shipHpDraft,
    stationContext,
    validateAssignments,
    validateLoad,
} from '../../../src/features/ship-manifest/ship-state.ts';
import { hasMatchingRevisions } from '../../../src/features/ship-manifest/ship-commit.ts';
import {
    migrateCrewQuality,
    migrateSailorRoster,
} from '../../../src/features/ship-manifest/ship-model.ts';
import {
    type ShipReceipt,
    type ShipState,
} from '../../../src/features/ship-manifest/ship.types.js';

function shipFixture(): ShipState {
    return {
        kind: 'Sailing ship',
        captain: 'Captain',
        lengthFt: 60,
        beamFt: 20,
        heightFt: 15,
        capacityKg: 4_000,
        treasury: { cp: 0, sp: 0, gp: 0, pp: 0 },
        loyalty: 3,
        skill: 3,
        floodingLevel: 0,
        components: [
            {
                id: 'hull',
                name: 'Hull',
                hp: 100,
                maxHp: 120,
                ac: 14,
                dt: 10,
                kg: 5_000,
            },
            {
                id: 'bow',
                name: 'Ballista',
                hp: 30,
                maxHp: 30,
                ac: 12,
                dt: 0,
                kg: 150,
            },
        ],
        sailors: { count: 20, incapacitated: 2 },
        officers: [
            {
                id: 'mate',
                name: 'Mate',
                actorId: 'actor',
                role: 'Officer',
                specialty: 'Engineer',
                stationId: 'sails',
            },
        ],
        stations: [{ id: 'sails', name: 'Sails', assigned: 6, required: 6 }],
        cargo: [
            {
                id: 'food',
                name: 'Rations',
                category: 'Food',
                quantity: 20,
                unit: 'box',
                kgPerUnit: 10,
                note: '',
            },
        ],
        passengers: [
            {
                id: 'group',
                name: 'Passengers',
                count: 5,
                kgTotal: 500,
                destination: 'Port',
            },
        ],
        rations: [],
        rationSettledDay: null,
        voyage: null,
        combat: null,
        maintenance: null,
        revisions: {
            ship: '',
            crew: '',
            cargo: '',
            rations: '',
            voyage: '',
            combat: '',
            maintenance: '',
            note: '',
        },
        recent: [],
    };
}

describe('crew ratings', () => {
    it('rounds average CQ down, including negative values', () => {
        expect(baseCrewQuality({ loyalty: 5, skill: 2 })).toBe(3);
        expect(baseCrewQuality({ loyalty: -5, skill: 2 })).toBe(-2);
        expect(baseCrewQuality({ loyalty: -10, skill: -10 })).toBe(-10);
        expect(baseCrewQuality({ loyalty: 10, skill: 10 })).toBe(10);
    });

    it.each([
        [-10, 'Ready to mutiny', 'Incompetent'],
        [-7, 'Hostile', 'Severely untrained'],
        [-4, 'Dissatisfied', 'Inexperienced'],
        [-1, 'Dissatisfied', 'Inexperienced'],
        [0, 'Dutiful', 'Average'],
        [3, 'Reliable', 'Practiced'],
        [5, 'Devoted', 'Experienced'],
        [7, 'Extremely loyal', 'Veteran'],
        [10, 'Unwavering', 'Elite'],
    ] as const)('labels rating %i', (value, loyalty, skill) => {
        const ratings = crewQualityRatings({ loyalty: value, skill: value });
        expect(ratings.map((rating) => rating.description)).toEqual([
            loyalty,
            skill,
        ]);
    });

    it('migrates existing CQ without overwriting existing ratings', () => {
        const legacy = { baseQuality: -3 };
        migrateCrewQuality(legacy);
        expect(legacy).toEqual({ loyalty: -3, skill: -3 });
        const mixed = { baseQuality: 4, loyalty: 8 };
        migrateCrewQuality(mixed);
        migrateCrewQuality(mixed);
        expect(mixed).toEqual({ loyalty: 8, skill: 4 });
    });
});

describe('ship manifest totals', () => {
    it('keeps incapacitated sailors aboard and counts passengers, mounted equipment and multiple roles once', () => {
        const ship = shipFixture();
        expect(crewTotals(ship)).toMatchObject({
            active: 18,
            incapacitated: 2,
            assigned: 6,
            free: 12,
        });
        expect(loadTotals(ship)).toMatchObject({
            total: 3000,
            aboard: 26,
            people: 2650,
            mounted: 150,
            goods: 0,
            rations: 200,
        });
    });

    it('counts tracked rations, legacy food and floodwater exactly once and marks the capacity on an overloaded bar', () => {
        const ship = shipFixture();
        ship.floodingLevel = 2;
        ship.cargo.push({ ...ship.cargo[0]!, id: 'goods', category: 'Goods' });
        ship.rations.push({
            id: 'stock',
            name: 'Biscuits',
            portions: 10,
            kgPerPortion: 0.9,
            stockedDay: 1,
            expiresDay: null,
            costGp: 0,
        });
        const load = loadTotals(ship);
        expect(load).toMatchObject({
            goods: 200,
            rations: 209,
            flooding: 2000,
            total: 5209,
        });
        const breakdown = loadBreakdown(load, ship.capacityKg);
        expect(breakdown.capacityMark).toBeCloseTo((4000 / 5209) * 100);
        expect(
            breakdown.categories.reduce((sum, { width }) => sum + width, 0),
        ).toBeCloseTo(100);
    });

    it('distinguishes just-enough, understaffed and globally overassigned stations', () => {
        const ship = shipFixture();
        expect(stationContext(ship, false)[0]?.status).toBe('Ready');
        ship.stations[0]!.assigned = 5;
        expect(stationContext(ship, false)[0]?.status).toBe('Needs sailors');
        expect(stationContext(ship, true)[0]?.status).toBe('Crew overassigned');
        expect(() =>
            validateAssignments(ship, [{ ...ship.stations[0]!, assigned: 19 }]),
        ).toThrow('active sailors');
    });

    it('uses unrounded load to enforce the limit and applies the turning penalty once', () => {
        const ship = {
            ...shipFixture(),
            capacityKg: 1_000,
            sailors: { count: 0, incapacitated: 0 },
            officers: [],
            components: [],
            passengers: [],
        };
        const withLoad = (kg: number) => ({
            ...ship,
            cargo: [{ ...ship.cargo[0]!, quantity: 1, kgPerUnit: kg }],
        });
        expect(loadTotals(withLoad(1000)).status).toBe('Within capacity');
        expect(loadTotals(withLoad(1175)).status).toBe(
            'Overloaded · −10 ft speed · +15 ft TD',
        );
        expect(loadTotals(withLoad(1500)).status).toBe('Combat Speed 0');
        expect(() =>
            validateLoad(withLoad(1499), withLoad(1500)),
        ).not.toThrow();
        expect(() => validateLoad(withLoad(1500), withLoad(1500.001))).toThrow(
            '150%',
        );
        expect(() =>
            validateLoad(withLoad(1600), withLoad(1550)),
        ).not.toThrow();
    });
});

describe('ship sailor migration', () => {
    it('combines old groups without changing saved assignments or migrating twice', () => {
        const stations = [{ id: 'sails', assigned: 4, preset: 5 }];
        const source = {
            sailors: [
                {
                    name: 'First crew',
                    count: 6,
                    incapacitated: 2,
                    kgPerSailor: 80,
                },
                {
                    name: 'Second crew',
                    count: 4,
                    incapacitated: 1,
                    kgPerSailor: 120,
                },
            ],
            stations,
        };
        migrateSailorRoster(source);
        migrateSailorRoster(source);
        expect(source.sailors).toEqual({ count: 10, incapacitated: 3 });
        expect(source.stations[0]?.assigned).toBe(4);
    });
});

describe('ship component HP', () => {
    it.each([
        ['25', 25],
        ['+5', 45],
        ['-18', 22],
        ['99999999999', 100],
        ['+61', 100],
        ['-41', 0],
        ['0', 0],
        ['+', 40],
        ['-', 40],
        ['', 40],
        ['2.5', 40],
        ['1+2', 40],
        [' 9', 40],
    ])('resolves %j against 40 / 100 HP', (value, expected) => {
        expect(resolveShipHp(value, 40, 100)).toBe(expected);
    });

    it('allows only digits and a single initial sign in drafts', () => {
        expect(
            ['', '+', '-', '+10', '-40', '0'].every((value) =>
                shipHpDraft.test(value),
            ),
        ).toBe(true);
        expect(
            ['+-', '1+', '2e3', '--5', '7.5'].some((value) =>
                shipHpDraft.test(value),
            ),
        ).toBe(false);
    });
});

describe('ship change tracking', () => {
    it('invalidates a stale cargo editor after the crew or capacity changes', () => {
        const before = shipFixture().revisions;
        expect(
            hasMatchingRevisions(before, { ...before, note: 'new' }, [
                'ship',
                'cargo',
                'crew',
            ]),
        ).toBe(true);
        expect(
            hasMatchingRevisions(before, { ...before, crew: 'new' }, [
                'ship',
                'cargo',
                'crew',
            ]),
        ).toBe(false);
    });

    it('shows both overlapping stock corrections even when filtering the log', () => {
        const first: ShipReceipt = {
            id: 'first',
            at: 1,
            user: 'One',
            scope: 'cargo',
            previous: '',
            summary: 'Updated barrels',
            detail: '3 → 2',
        };
        const second = {
            ...first,
            id: 'second',
            at: 2,
            user: 'Two',
            detail: '3 → 1',
        };
        const later = { ...first, id: 'third', at: 3, previous: 'second' };
        const view = logPage(
            [first, second, later],
            { text: 'barrels', scope: '', user: 'two', since: 0, until: 0 },
            0,
        );
        expect(view.hasConflict).toBe(true);
        expect(view.rows).toHaveLength(1);
        expect(view.rows[0]).toMatchObject({
            id: 'second',
            hasConflict: true,
            detail: '3 → 1',
        });
    });
});
