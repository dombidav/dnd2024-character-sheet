import { describe, expect, it } from 'vitest';
import {
    crewTotals,
    loadTotals,
    logPage,
    stationContext,
    validateAssignments,
    validateLoad,
} from '../../../src/features/ship-manifest/ship-state.ts';
import { hasMatchingRevisions } from '../../../src/features/ship-manifest/ship-commit.ts';
import {
    type ShipReceipt,
    type ShipState,
} from '../../../src/features/ship-manifest/ship.types.js';

function shipFixture(): ShipState {
    return {
        kind: 'Sailing ship',
        captain: 'Captain',
        capacityKg: 4_000,
        baseQuality: 3,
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
        sailors: [
            {
                id: 'group',
                name: 'Sailors',
                count: 20,
                incapacitated: 2,
                kgPerSailor: 100,
            },
        ],
        officers: [
            {
                id: 'mate',
                name: 'Mate',
                actorId: 'actor',
                role: 'Officer',
                specialty: 'Engineer',
                stationId: 'sails',
                kg: 100,
            },
        ],
        stations: [
            { id: 'sails', name: 'Sails', assigned: 6, required: 6, preset: 6 },
        ],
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
        revisions: { ship: '', crew: '', cargo: '', note: '' },
        recent: [],
    };
}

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
            total: 2950,
            aboard: 26,
            people: 2600,
            mounted: 150,
            goods: 200,
        });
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
            sailors: [],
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
