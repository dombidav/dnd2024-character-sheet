import { getShipState } from './ship-model.ts';
import {
    CARGO_CATEGORIES,
    formatKg,
    loadTotals,
    validateAssignments,
    validateLoad,
} from './ship-state.ts';
import {
    type EditorField,
    type ShipChange,
    type ShipScope,
    type ShipSection,
    type ShipState,
} from './ship.types.js';

export function isShipSection(value: string | undefined): value is ShipSection {
    return (
        value === 'components' ||
        value === 'sailors' ||
        value === 'officers' ||
        value === 'stations' ||
        value === 'cargo' ||
        value === 'passengers'
    );
}

function text(value: FormData, key: string, isRequired = false): string {
    const raw = value.get(key);
    const result = typeof raw === 'string' ? raw.trim() : '';
    if (result.length > 500 || (isRequired && !result))
        throw new Error(`Invalid ${key}.`);
    return result;
}

function number(value: FormData, field: EditorField): number {
    const raw = text(value, field.name, true);
    const result = Number(raw);
    if (
        !Number.isFinite(result) ||
        result < (field.min ?? 0) ||
        result > (field.max ?? 1_000_000_000) ||
        (field.kind === 'integer' && !Number.isInteger(result))
    )
        throw new Error(`Enter a valid ${field.label.toLowerCase()}.`);
    return result;
}

function field(
    name: string,
    label: string,
    value: string | number,
    options?: Partial<EditorField>,
): EditorField {
    return { name, label, value, ...options };
}

function integer(
    name: string,
    label: string,
    value: number,
    min = 0,
    max = 1_000_000_000,
): EditorField {
    return field(name, label, value, {
        kind: 'integer',
        min,
        max,
        isRequired: true,
    });
}

function decimal(name: string, label: string, value: number): EditorField {
    return field(name, label, value, { kind: 'decimal', isRequired: true });
}

async function ask(
    doc: Document,
    title: string,
    fields: readonly EditorField[],
    message?: string,
): Promise<FormData | null> {
    const content = doc.createElement('div');
    content.className = 'ship-manifest-dialog';
    if (message) {
        const paragraph = doc.createElement('p');
        paragraph.textContent = message;
        content.append(paragraph);
    }
    let isFirst = true;
    for (const spec of fields) {
        const label = doc.createElement('label');
        const caption = doc.createElement('span');
        caption.textContent = spec.label;
        label.append(caption);
        const input =
            spec.kind === 'select'
                ? doc.createElement('select')
                : doc.createElement('input');
        input.name = spec.name;
        input.required = spec.isRequired ?? false;
        if (input.tagName === 'SELECT') {
            for (const choice of spec.choices ?? []) {
                const option = doc.createElement('option');
                option.value = choice.value;
                option.textContent = choice.label;
                option.defaultSelected = choice.value === spec.value;
                input.append(option);
            }
        } else if (input instanceof doc.defaultView!.HTMLInputElement) {
            input.type =
                spec.kind === 'integer' || spec.kind === 'decimal'
                    ? 'number'
                    : 'text';
            input.setAttribute('value', String(spec.value));
            if (input.type === 'number') {
                input.min = String(spec.min ?? 0);
                input.max = String(spec.max ?? 1_000_000_000);
                input.step = spec.kind === 'integer' ? '1' : 'any';
            } else input.maxLength = spec.length ?? 500;
        }
        if (isFirst) {
            input.autofocus = true;
            isFirst = false;
        }
        label.append(input);
        content.append(label);
    }
    const result = await foundry.applications.api.DialogV2.wait({
        window: { title },
        position: { width: 430 },
        modal: true,
        rejectClose: false,
        content: content.outerHTML,
        buttons: [
            {
                action: 'save',
                label: 'Save',
                default: true,
                callback: (_event: Event, button: HTMLButtonElement) =>
                    button.form?.reportValidity()
                        ? new FormData(button.form)
                        : null,
            },
            { action: 'cancel', label: 'Cancel' },
        ],
    });
    return result instanceof FormData ? result : null;
}

function changedFields(fields: readonly EditorField[], data: FormData): string {
    return fields
        .flatMap((spec) => {
            const next = text(data, spec.name);
            if (String(spec.value) === next) return [];
            return [
                `${spec.label}: ${spec.value === '' ? '—' : spec.value} → ${next || '—'}`,
            ];
        })
        .join(' · ');
}

function quantityAt(
    data: FormData,
    fields: readonly EditorField[],
    key: string,
): number {
    const spec = fields.find((candidate) => candidate.name === key);
    if (!spec) throw new Error(`Unknown numeric field: ${key}.`);
    return number(data, spec);
}

function applyRow<T extends { id: string }>(rows: readonly T[], next: T): T[] {
    const index = rows.findIndex((row) => row.id === next.id);
    if (index === -1) return [...rows, next];
    const result = rows.slice();
    result[index] = next;
    return result;
}

const crewScopes = ['crew'] as const;
const loadScopes = ['ship', 'crew', 'cargo'] as const;

function snapshotShip(actor: foundry.documents.Actor): ShipState {
    const {
        kind,
        captain,
        capacityKg,
        baseQuality,
        components,
        sailors,
        officers,
        stations,
        cargo,
        passengers,
        revisions,
        recent,
    } = getShipState(actor);
    return {
        kind,
        captain,
        capacityKg,
        baseQuality,
        components,
        sailors,
        officers,
        stations,
        cargo,
        passengers,
        revisions,
        recent,
    };
}

export async function editShipDetails(
    actor: foundry.documents.Actor,
    doc: Document,
): Promise<ShipChange | null> {
    const ship = snapshotShip(actor);
    const fields = [
        field('name', 'Ship name', actor.name ?? '', { isRequired: true }),
        field('kind', 'Ship class', ship.kind, { isRequired: true }),
        field('captain', 'Captain', ship.captain),
        decimal('capacityKg', 'Cargo capacity (kg)', ship.capacityKg),
        integer('baseQuality', 'Base crew quality', ship.baseQuality, -10, 10),
    ];
    const data = await ask(doc, 'Ship details', fields);
    if (!data) return null;
    const detail = changedFields(fields, data);
    if (!detail) return null;
    return {
        scope: 'ship',
        watched: ['ship'],
        summary: 'Ship details updated',
        detail,
        update: {
            name: text(data, 'name', true),
            'system.kind': text(data, 'kind', true),
            'system.captain': text(data, 'captain'),
            'system.capacityKg': quantityAt(data, fields, 'capacityKg'),
            'system.baseQuality': quantityAt(data, fields, 'baseQuality'),
        },
    };
}

export async function editShipRow(
    actor: foundry.documents.Actor,
    doc: Document,
    section: ShipSection,
    rowId: string | undefined,
    isEditing: boolean,
): Promise<ShipChange | null> {
    const ship = snapshotShip(actor);
    const id = rowId ?? foundry.utils.randomID();
    if (rowId && !ship[section].some((row) => row.id === rowId))
        throw new Error('This row is no longer available.');
    let scope: ShipScope = 'crew';
    let watched: readonly ShipScope[] = loadScopes;
    let result: ShipState;
    let title: string;
    let name: string;
    let detail: string;
    switch (section) {
        case 'components': {
            const row = ship.components.find((item) => item.id === rowId);
            if (!isEditing && !row) return null;
            scope = 'ship';
            title = isEditing ? 'Ship component' : `Update ${row?.name} HP`;
            const fields: EditorField[] = [
                ...(isEditing
                    ? [
                          field('name', 'Component', row?.name ?? '', {
                              isRequired: true,
                          }),
                      ]
                    : []),
                integer(
                    'hp',
                    'Current HP',
                    row?.hp ?? 0,
                    0,
                    isEditing ? 1_000_000_000 : row?.maxHp,
                ),
                ...(isEditing
                    ? [
                          integer('maxHp', 'Maximum HP', row?.maxHp ?? 0),
                          integer('ac', 'Armor Class', row?.ac ?? 0),
                          integer('dt', 'Damage threshold', row?.dt ?? 0),
                          ...(!['hull', 'sails', 'helm'].includes(id)
                              ? [decimal('kg', 'Cargo mass (kg)', row?.kg ?? 0)]
                              : []),
                      ]
                    : []),
            ];
            const data = await ask(doc, title, fields);
            if (!data) return null;
            const hp = quantityAt(data, fields, 'hp');
            const maxHp = isEditing
                ? quantityAt(data, fields, 'maxHp')
                : (row?.maxHp ?? 0);
            if (hp > maxHp)
                throw new Error('Current HP cannot exceed maximum HP.');
            name = isEditing ? text(data, 'name', true) : (row?.name ?? '');
            const next = {
                id,
                name,
                hp,
                maxHp,
                ac: isEditing ? quantityAt(data, fields, 'ac') : (row?.ac ?? 0),
                dt: isEditing ? quantityAt(data, fields, 'dt') : (row?.dt ?? 0),
                kg:
                    isEditing && !['hull', 'sails', 'helm'].includes(id)
                        ? quantityAt(data, fields, 'kg')
                        : (row?.kg ?? 0),
            };
            result = { ...ship, components: applyRow(ship.components, next) };
            detail = changedFields(fields, data);
            break;
        }
        case 'sailors': {
            const row = ship.sailors.find((item) => item.id === rowId);
            title = 'Sailor group';
            const fields = [
                field('name', 'Group name', row?.name ?? 'Sailors', {
                    isRequired: true,
                }),
                integer('count', 'Sailors aboard', row?.count ?? 1, 1),
                integer(
                    'incapacitated',
                    'Incapacitated',
                    row?.incapacitated ?? 0,
                ),
                decimal(
                    'kgPerSailor',
                    'Mass per sailor (kg)',
                    row?.kgPerSailor ?? 100,
                ),
            ];
            const data = await ask(doc, title, fields);
            if (!data) return null;
            name = text(data, 'name', true);
            const count = quantityAt(data, fields, 'count');
            const incapacitated = quantityAt(data, fields, 'incapacitated');
            if (incapacitated > count)
                throw new Error(
                    'Incapacitated sailors cannot exceed the group size.',
                );
            result = {
                ...ship,
                sailors: applyRow(ship.sailors, {
                    id,
                    name,
                    count,
                    incapacitated,
                    kgPerSailor: quantityAt(data, fields, 'kgPerSailor'),
                }),
            };
            detail = changedFields(fields, data);
            break;
        }
        case 'officers': {
            const row = ship.officers.find((item) => item.id === rowId);
            title = 'Officer or specialist';
            const fields = [
                field('name', 'Name', row?.name ?? '', { isRequired: true }),
                field(
                    'actorId',
                    'Linked Actor UUID or ID (optional)',
                    row?.actorId ?? '',
                ),
                field('role', 'Ship role', row?.role ?? ''),
                field('specialty', 'Specialty', row?.specialty ?? ''),
                field('stationId', 'Station led', row?.stationId ?? '', {
                    kind: 'select',
                    choices: [
                        { value: '', label: 'Unassigned' },
                        ...ship.stations.map((station) => ({
                            value: station.id,
                            label: station.name,
                        })),
                    ],
                }),
                decimal('kg', 'Person and gear (kg)', row?.kg ?? 0),
            ];
            const data = await ask(doc, title, fields);
            if (!data) return null;
            name = text(data, 'name', true);
            const actorId = text(data, 'actorId').replace(/^Actor\./, '');
            if (
                actorId &&
                actorId !== row?.actorId &&
                (!game.actors.get(actorId) || actorId === actor.id)
            )
                throw new Error(
                    'Choose a different world Actor or leave the link blank.',
                );
            if (
                actorId &&
                ship.officers.some(
                    (item) => item.id !== id && item.actorId === actorId,
                )
            )
                throw new Error(
                    'That Actor is already on the roster. Edit their existing roles.',
                );
            const stationId = text(data, 'stationId');
            if (
                stationId &&
                (!ship.stations.some((station) => station.id === stationId) ||
                    ship.officers.some(
                        (item) =>
                            item.id !== id && item.stationId === stationId,
                    ))
            )
                throw new Error(
                    'Choose an existing station without another officer.',
                );
            result = {
                ...ship,
                officers: applyRow(ship.officers, {
                    id,
                    name,
                    actorId,
                    role: text(data, 'role'),
                    specialty: text(data, 'specialty'),
                    stationId,
                    kg: quantityAt(data, fields, 'kg'),
                }),
            };
            detail = changedFields(fields, data);
            break;
        }
        case 'stations': {
            const row = ship.stations.find((item) => item.id === rowId);
            if (!isEditing && !row) return null;
            title = isEditing
                ? 'Ship station'
                : `Assign sailors to ${row?.name}`;
            watched = crewScopes;
            const fields = [
                ...(isEditing
                    ? [
                          field('name', 'Station', row?.name ?? '', {
                              isRequired: true,
                          }),
                          integer(
                              'required',
                              'Sailors needed',
                              row?.required ?? 0,
                          ),
                      ]
                    : []),
                integer('assigned', 'Assigned now', row?.assigned ?? 0),
                ...(isEditing
                    ? [
                          integer(
                              'preset',
                              'Battle Stations preset',
                              row?.preset ?? 0,
                          ),
                      ]
                    : []),
            ];
            const data = await ask(doc, title, fields);
            if (!data) return null;
            name = isEditing ? text(data, 'name', true) : (row?.name ?? '');
            const stations = applyRow(ship.stations, {
                id,
                name,
                assigned: quantityAt(data, fields, 'assigned'),
                required: isEditing
                    ? quantityAt(data, fields, 'required')
                    : (row?.required ?? 0),
                preset: isEditing
                    ? quantityAt(data, fields, 'preset')
                    : (row?.preset ?? 0),
            });
            if (
                stations.find((station) => station.id === id)?.assigned !==
                row?.assigned
            )
                validateAssignments(ship, stations);
            result = { ...ship, stations };
            detail = changedFields(fields, data);
            break;
        }
        case 'cargo': {
            const row = ship.cargo.find((item) => item.id === rowId);
            scope = 'cargo';
            title = 'Cargo entry';
            const fields = [
                field('name', 'Item', row?.name ?? '', { isRequired: true }),
                field('category', 'Category', row?.category ?? 'Goods', {
                    kind: 'select',
                    choices: CARGO_CATEGORIES.map((value) => ({
                        value,
                        label: value,
                    })),
                }),
                decimal('quantity', 'Recorded quantity', row?.quantity ?? 1),
                field('unit', 'Unit', row?.unit ?? 'units', {
                    isRequired: true,
                }),
                decimal('kgPerUnit', 'Mass per unit (kg)', row?.kgPerUnit ?? 0),
                field('note', 'Note', row?.note ?? ''),
            ];
            const data = await ask(doc, title, fields);
            if (!data) return null;
            name = text(data, 'name', true);
            const category = text(data, 'category', true);
            if (!CARGO_CATEGORIES.includes(category))
                throw new Error('Choose a cargo category.');
            result = {
                ...ship,
                cargo: applyRow(ship.cargo, {
                    id,
                    name,
                    category,
                    quantity: quantityAt(data, fields, 'quantity'),
                    unit: text(data, 'unit', true),
                    kgPerUnit: quantityAt(data, fields, 'kgPerUnit'),
                    note: text(data, 'note'),
                }),
            };
            detail = changedFields(fields, data);
            break;
        }
        case 'passengers': {
            const row = ship.passengers.find((item) => item.id === rowId);
            scope = 'cargo';
            title = 'Passenger group';
            const fields = [
                field('name', 'Name', row?.name ?? '', { isRequired: true }),
                integer('count', 'Passengers', row?.count ?? 1, 1),
                decimal(
                    'kgTotal',
                    'Group and baggage (total kg)',
                    row?.kgTotal ?? 0,
                ),
                field('destination', 'Destination', row?.destination ?? ''),
            ];
            const data = await ask(doc, title, fields);
            if (!data) return null;
            name = text(data, 'name', true);
            result = {
                ...ship,
                passengers: applyRow(ship.passengers, {
                    id,
                    name,
                    count: quantityAt(data, fields, 'count'),
                    kgTotal: quantityAt(data, fields, 'kgTotal'),
                    destination: text(data, 'destination'),
                }),
            };
            detail = changedFields(fields, data);
            break;
        }
    }
    if (rowId && !detail) return null;
    if (watched === loadScopes) {
        validateLoad(ship, result);
        const before = loadTotals(ship).total;
        const after = loadTotals(result).total;
        if (before !== after) {
            const load = `Ship load: ${formatKg(before)} → ${formatKg(after)} kg`;
            const isApproved = await foundry.applications.api.DialogV2.confirm({
                window: { title: 'Confirm load change' },
                content: `<p>${load}</p>`,
                modal: true,
                rejectClose: false,
            });
            if (!isApproved) return null;
            detail = detail ? `${detail} · ${load}` : load;
        }
    }
    return {
        scope,
        watched,
        summary: `${rowId ? 'Updated' : 'Added'} ${name}`,
        detail: detail || title,
        update: { [`system.${section}`]: result[section] },
    };
}

export async function removeShipRow(
    actor: foundry.documents.Actor,
    doc: Document,
    section: ShipSection,
    id: string,
): Promise<ShipChange | null> {
    const ship = snapshotShip(actor);
    const row = ship[section].find((item) => item.id === id);
    if (
        !row ||
        (section === 'components' && ['hull', 'sails', 'helm'].includes(id))
    )
        return null;
    if (
        section === 'stations' &&
        ship.officers.some((officer) => officer.stationId === id)
    )
        throw new Error('Unassign the officer before removing this station.');
    const scope =
        section === 'components'
            ? 'ship'
            : section === 'cargo' || section === 'passengers'
              ? 'cargo'
              : 'crew';
    const fields = [field('reason', 'Reason', '', { isRequired: true })];
    const rows = ship[section].filter((item) => item.id !== id);
    const next = { ...ship, [section]: rows };
    const before = loadTotals(ship).total;
    const after = loadTotals(next).total;
    const load =
        before !== after
            ? `Ship load: ${formatKg(before)} → ${formatKg(after)} kg`
            : undefined;
    const data = await ask(doc, `Remove ${row.name}`, fields, load);
    if (!data) return null;
    const detail = [text(data, 'reason', true), load]
        .filter(Boolean)
        .join(' · ');
    return {
        scope,
        watched: loadScopes,
        summary: `Removed ${row.name}`,
        detail,
        update: { [`system.${section}`]: rows },
    };
}

export async function addShipNote(doc: Document): Promise<ShipChange | null> {
    const data = await ask(doc, 'Add a public note', [
        field('title', 'Title', '', { isRequired: true }),
        field('note', 'Note', '', { isRequired: true }),
    ]);
    return data
        ? {
              scope: 'note',
              watched: [],
              summary: text(data, 'title', true),
              detail: text(data, 'note', true),
              update: {},
          }
        : null;
}

export async function useBattleStations(
    ship: ShipState,
): Promise<ShipChange | null> {
    const stations = ship.stations.map((station) => ({
        ...station,
        assigned: station.preset,
    }));
    validateAssignments(ship, stations);
    const detail = stations
        .flatMap((station, i) => {
            const before = ship.stations[i]?.assigned;
            return station.assigned === before
                ? []
                : [`${station.name}: ${before} → ${station.assigned}`];
        })
        .join(' · ');
    if (!detail) return null;
    const isApproved = await foundry.applications.api.DialogV2.confirm({
        window: { title: 'Apply Battle Stations?' },
        modal: true,
        rejectClose: false,
        content:
            'This replaces current sailor assignments with the saved preset.',
    });
    return isApproved
        ? {
              scope: 'crew',
              watched: crewScopes,
              summary: 'Applied Battle Stations',
              detail,
              update: { 'system.stations': stations },
          }
        : null;
}
