import {
    type ShipReceipt,
    type ShipState,
    type ShipStation,
} from './ship.types.js';

export const CARGO_CATEGORIES = [
    'Goods',
    'Equipment',
    'Ammunition',
    'Food',
    'Repair supplies',
    'Loot',
    'Other',
];

export function baseCrewQuality(
    ship: Pick<ShipState, 'loyalty' | 'skill'>,
): number {
    return Math.floor((ship.loyalty + ship.skill) / 2);
}

const ratingThresholds = [10, 7, 5, 3, 0, -4, -7, -10];
const loyaltyDescriptions = [
    'Unwavering',
    'Extremely loyal',
    'Devoted',
    'Reliable',
    'Dutiful',
    'Dissatisfied',
    'Hostile',
    'Ready to mutiny',
];
const skillDescriptions = [
    'Elite',
    'Veteran',
    'Experienced',
    'Practiced',
    'Average',
    'Inexperienced',
    'Severely untrained',
    'Incompetent',
];

export function crewQualityRatings(ship: Pick<ShipState, 'loyalty' | 'skill'>) {
    return [
        { key: 'loyalty', label: 'Loyalty', value: ship.loyalty },
        { key: 'skill', label: 'Skill', value: ship.skill },
    ].map((rating) => {
        const value = rating.value;
        const tier = ratingThresholds.findIndex(
            (threshold) => value >= threshold,
        );
        const descriptions =
            rating.key === 'loyalty' ? loyaltyDescriptions : skillDescriptions;
        return {
            ...rating,
            description: descriptions[tier],
            displayValue: value > 0 ? `+${value}` : String(value),
            position: (value + 10) * 5,
        };
    });
}
const kilograms = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
});
export const loadScopes = ['ship', 'crew', 'cargo', 'rations'] as const;
export const LOAD_CATEGORIES = [
    { key: 'goods', label: 'Goods' },
    { key: 'people', label: 'People and gear' },
    { key: 'mounted', label: 'Mounted components' },
    { key: 'rations', label: 'Rations' },
    { key: 'flooding', label: 'Flooding' },
] as const;

export const shipHpDraft = /^[+-]?\d*$/;

export function resolveShipHp(
    value: string,
    hp: number,
    maxHp: number,
): number {
    if (!/^[+-]?\d+$/.test(value)) return hp;
    const amount = Number(value);
    const next = value[0] === '+' || value[0] === '-' ? hp + amount : amount;
    return Math.max(0, Math.min(maxHp, next));
}

export function formatKg(value: number): string {
    return kilograms.format(value);
}

export function formatDate(value: number): string {
    return date.format(value);
}

export function crewTotals(ship: ShipState) {
    const { count, incapacitated } = ship.sailors;
    const active = count - incapacitated;
    let assigned = 0;
    for (const station of ship.stations) assigned += station.assigned;
    return {
        active,
        incapacitated,
        assigned,
        free: Math.max(0, active - assigned),
        isOverAssigned: assigned > active,
    };
}

export function loadTotals(ship: ShipState) {
    let goods = 0;
    let rations = 0;
    let people = ship.sailors.count * 100 + ship.officers.length * 150;
    let mounted = 0;
    let aboard = ship.sailors.count + ship.officers.length;
    for (const row of ship.cargo) {
        const kg = row.quantity * row.kgPerUnit;
        if (row.category === 'Food') rations += kg;
        else goods += kg;
    }
    for (const row of ship.rations) rations += row.portions * row.kgPerPortion;
    for (const row of ship.passengers) {
        people += row.kgTotal;
        aboard += row.count;
    }
    const mountedItemIds = ship.weaponItems?.length
        ? new Set<string>()
        : undefined;
    for (const row of ship.components) {
        if (row.id !== 'hull' && row.id !== 'sails' && row.id !== 'helm')
            mounted += row.kg;
        if (row.itemId) mountedItemIds?.add(row.itemId);
    }
    for (const item of ship.weaponItems ?? [])
        if (!mountedItemIds?.has(item.id)) goods += item.definition.kg;
    const flooding = ship.floodingLevel * 1000;
    const total = goods + people + mounted + rations + flooding;
    const ratio = ship.capacityKg > 0 ? total / ship.capacityKg : null;
    const loadLabel = ratio === null ? '—' : `${percent.format(ratio * 100)}%`;
    const status =
        ratio === null
            ? 'Set cargo capacity in Edit'
            : ratio >= 1.5
              ? 'Combat Speed 0'
              : ratio > 1
                ? `Overloaded · −${Math.ceil((10 * (total - ship.capacityKg)) / ship.capacityKg) * 5} ft speed · +15 ft TD`
                : 'Within capacity';
    return {
        total,
        goods,
        people,
        mounted,
        rations,
        flooding,
        aboard,
        loadLabel,
        status,
        isOverloaded: ratio !== null && ratio > 1,
    };
}

export function loadBreakdown(
    load: ReturnType<typeof loadTotals>,
    capacity: number,
) {
    const scale = Math.max(load.total, capacity);
    return {
        categories: LOAD_CATEGORIES.map(({ key, label }) => ({
            key,
            label,
            kg: formatKg(load[key]),
            width: scale > 0 ? (load[key] / scale) * 100 : 0,
        })),
        capacityMark: load.isOverloaded ? (capacity / scale) * 100 : 0,
    };
}

export function validateLoad(before: ShipState, after: ShipState): void {
    const next = loadTotals(after).total;
    if (
        after.capacityKg > 0 &&
        next > after.capacityKg * 1.5 &&
        next > loadTotals(before).total
    ) {
        throw new Error(
            'This change would load the ship beyond 150% capacity.',
        );
    }
}

export function validateAssignments(
    ship: ShipState,
    stations: readonly ShipStation[],
): void {
    const { active, assigned } = crewTotals(ship);
    const next = stations.reduce((sum, station) => sum + station.assigned, 0);
    if (next > active && next >= assigned)
        throw new Error(
            'There are not enough active sailors for that assignment.',
        );
}

export function stationContext(ship: ShipState, isOverAssigned: boolean) {
    const leads = new Map<string, string>();
    for (const officer of ship.officers) {
        if (officer.stationId) leads.set(officer.stationId, officer.name);
    }
    return ship.stations.map((station) => ({
        ...station,
        lead: leads.get(station.id),
        status: isOverAssigned
            ? 'Crew overassigned'
            : station.assigned < station.required
              ? 'Needs sailors'
              : !leads.has(station.id)
                ? 'Needs officer'
                : 'Ready',
    }));
}

export function logPage(
    receipts: readonly ShipReceipt[],
    filter: {
        text: string;
        scope: string;
        user: string;
        since: number;
        until: number;
    },
    page: number,
) {
    const branches = new Map<string, string>();
    const conflicts = new Set<string>();
    for (const receipt of receipts) {
        if (receipt.scope === 'note') continue;
        const key = `${receipt.scope}/${receipt.previous}`;
        const other = branches.get(key);
        if (other) {
            conflicts.add(receipt.id);
            conflicts.add(other);
        } else branches.set(key, receipt.id);
    }
    const search = filter.text.trim().toLowerCase();
    const author = filter.user.trim().toLowerCase();
    const matched = receipts
        .filter(
            (row) =>
                (!filter.scope || row.scope === filter.scope) &&
                (!author || row.user.toLowerCase().includes(author)) &&
                (!filter.since || row.at >= filter.since) &&
                (!filter.until || row.at < filter.until) &&
                (!search ||
                    `${row.summary} ${row.detail}`
                        .toLowerCase()
                        .includes(search)),
        )
        .sort((a, b) => b.at - a.at);
    const pageSize = 25;
    const pages = Math.max(1, Math.ceil(matched.length / pageSize));
    const index = Math.min(Math.max(0, page), pages - 1);
    return {
        rows: matched
            .slice(index * pageSize, (index + 1) * pageSize)
            .map((row) => ({
                ...row,
                date: formatDate(row.at),
                hasConflict: conflicts.has(row.id),
            })),
        hasConflict: conflicts.size > 0,
        pageNumber: index + 1,
        pages,
        hasPrevious: index > 0,
        hasNext: index + 1 < pages,
    };
}
