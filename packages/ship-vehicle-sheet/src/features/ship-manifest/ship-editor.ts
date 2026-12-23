import { waitForShipDialog } from './ship-dialog.ts';
import { getShipState, MAX_BASE_CREW_QUALITY } from './ship-model.ts';
import {
    CARGO_CATEGORIES,
    formatKg,
    loadScopes,
    loadTotals,
    validateAssignments,
    validateLoad,
} from './ship-state.ts';
import {
    type EditorField,
    type FieldChoice,
    type ShipApplication,
    type ShipChange,
    type ShipScope,
    type ShipSection,
    type ShipState,
} from './ship.types.js';

export function isShipSection(value: string | undefined): value is ShipSection {
    return (
        value === 'components' ||
        value === 'officers' ||
        value === 'stations' ||
        value === 'cargo' ||
        value === 'passengers'
    );
}

export function text(value: FormData, key: string, isRequired = false): string {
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

export function field(
    name: string,
    label: string,
    value: string | number,
    options?: Partial<EditorField>,
): EditorField {
    return { name, label, value, ...options };
}

export function integer(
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

export function decimal(
    name: string,
    label: string,
    value: number,
): EditorField {
    return field(name, label, value, { kind: 'decimal', isRequired: true });
}

export async function ask(
    host: ShipApplication,
    title: string,
    fields: readonly EditorField[],
    message?: string,
): Promise<FormData | null> {
    const doc = host.element.ownerDocument;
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
                : spec.kind === 'textarea'
                  ? doc.createElement('textarea')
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
            if (spec.suggestions?.length) {
                const list = doc.createElement('datalist');
                list.id = `ship-choices-${foundry.utils.randomID()}`;
                input.setAttribute('list', list.id);
                for (const value of spec.suggestions) {
                    const option = doc.createElement('option');
                    option.value = value;
                    list.append(option);
                }
                label.append(list);
            }
        } else if (input instanceof doc.defaultView!.HTMLTextAreaElement) {
            input.textContent = String(spec.value);
            input.maxLength = spec.length ?? 500;
        }
        if (isFirst) {
            input.autofocus = true;
            isFirst = false;
        }
        label.append(input);
        content.append(label);
    }
    const result = await waitForShipDialog(host, {
        window: { title },
        position: { width: 430 },
        modal: true,
        content: content.outerHTML,
        buttons: [
            {
                action: 'save',
                label: 'Save',
                default: true,
                callback: (_event: Event, button: HTMLButtonElement) =>
                    button.form ? new FormData(button.form) : null,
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

export function quantityAt(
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

export function snapshotShip(actor: foundry.documents.Actor): ShipState {
    const {
        kind,
        captain,
        lengthFt,
        beamFt,
        heightFt,
        capacityKg,
        treasury,
        loyalty,
        skill,
        floodingLevel,
        components,
        sailors,
        officers,
        stations,
        cargo,
        passengers,
        rations,
        rationSettledDay,
        voyage,
        combat,
        maintenance,
        revisions,
        recent,
    } = getShipState(actor);
    return {
        kind,
        captain,
        lengthFt,
        beamFt,
        heightFt,
        capacityKg,
        treasury,
        loyalty,
        skill,
        floodingLevel,
        components,
        sailors,
        officers,
        stations,
        cargo,
        passengers,
        rations,
        rationSettledDay,
        voyage,
        combat,
        maintenance,
        revisions,
        recent,
    };
}

export async function editShipDetails(
    actor: foundry.documents.Actor,
    host: ShipApplication,
): Promise<ShipChange | null> {
    const ship = snapshotShip(actor);
    const isGm = game.user.isGM;
    const fields = [
        field('name', 'Ship name', actor.name ?? '', { isRequired: true }),
        field('kind', 'Ship class', ship.kind, { isRequired: true }),
        field('captain', 'Captain', ship.captain),
        decimal('lengthFt', 'Length (ft)', ship.lengthFt),
        decimal('beamFt', 'Beam (ft)', ship.beamFt),
        decimal('heightFt', 'Height (ft)', ship.heightFt),
        decimal('capacityKg', 'Cargo capacity (kg)', ship.capacityKg),
        ...(isGm
            ? [
                  integer(
                      'floodingLevel',
                      'Flooding level (1,000 kg per level)',
                      ship.floodingLevel,
                  ),
              ]
            : []),
    ];
    const data = await ask(host, 'Ship details', fields);
    if (!data) return null;
    const changed = fields.filter(
        (spec) => String(spec.value) !== text(data, spec.name),
    );
    const detail = changedFields(changed, data);
    if (!detail) return null;
    return {
        scope: 'ship',
        watched: ['ship'],
        summary: 'Ship details updated',
        detail,
        isGmOnly: changed.some((spec) => spec.name === 'floodingLevel'),
        update: Object.fromEntries(
            changed.map((spec) => [
                spec.name === 'name' ? 'name' : `system.${spec.name}`,
                spec.kind
                    ? number(data, spec)
                    : text(data, spec.name, spec.isRequired),
            ]),
        ),
    };
}

export async function editShipTreasury(
    actor: foundry.documents.Actor,
    host: ShipApplication,
): Promise<ShipChange | null> {
    const balance = getShipState(actor).treasury;
    const fields = (['cp', 'sp', 'gp', 'pp'] as const).map((coin) =>
        integer(
            coin,
            coin.toUpperCase(),
            balance[coin],
            0,
            Number.MAX_SAFE_INTEGER,
        ),
    );
    const data = await ask(host, 'Ship treasury', fields);
    if (!data) return null;
    const update: Record<string, number> = {};
    const changes: string[] = [];
    for (const spec of fields) {
        const next = number(data, spec);
        if (next === spec.value) continue;
        changes.push(`${spec.label} ${spec.value} → ${next}`);
        update[`system.treasury.${spec.name}`] = next;
    }
    if (!changes.length) return null;
    return {
        scope: 'ship',
        watched: ['ship'],
        summary: 'Updated ship treasury',
        detail: changes.join(' · '),
        update,
    };
}

export async function confirmLoadChange(
    host: ShipApplication,
    ship: ShipState,
    result: ShipState,
    detail: string,
): Promise<string | null> {
    validateLoad(ship, result);
    const before = loadTotals(ship).total;
    const after = loadTotals(result).total;
    if (before === after) return detail;
    const load = `Ship load: ${formatKg(before)} → ${formatKg(after)} kg`;
    const choice = await waitForShipDialog(host, {
        window: { title: 'Confirm load change' },
        content: `<p>${load}</p>`,
        modal: true,
        buttons: [
            { action: 'confirm', label: 'Yes', default: true },
            { action: 'cancel', label: 'No' },
        ],
    });
    if (choice !== 'confirm') return null;
    return detail ? `${detail} · ${load}` : load;
}

export async function editCrewRating(
    actor: foundry.documents.Actor,
    host: ShipApplication,
    key: 'loyalty' | 'skill',
): Promise<ShipChange | null> {
    const ship = getShipState(actor);
    const label = key === 'loyalty' ? 'Loyalty' : 'Skill';
    const previous = ship[key];
    const fields = [
        integer(
            key,
            label,
            previous,
            -MAX_BASE_CREW_QUALITY,
            MAX_BASE_CREW_QUALITY,
        ),
    ];
    const data = await ask(host, label, fields);
    if (!data) return null;
    const next = quantityAt(data, fields, key);
    if (next === previous) return null;
    return {
        scope: 'crew',
        watched: crewScopes,
        summary: `Updated crew ${label.toLowerCase()}`,
        detail: `${label}: ${previous} → ${next}`,
        update: { [`system.${key}`]: next },
    };
}

export async function editShipSailors(
    actor: foundry.documents.Actor,
    host: ShipApplication,
): Promise<ShipChange | null> {
    const ship = snapshotShip(actor);
    const fields = [
        integer('count', 'Sailors aboard', ship.sailors.count),
        integer('incapacitated', 'Incapacitated', ship.sailors.incapacitated),
    ];
    const data = await ask(host, 'Sailors', fields);
    if (!data) return null;
    const changes = changedFields(fields, data);
    if (!changes) return null;
    const count = quantityAt(data, fields, 'count');
    const incapacitated = quantityAt(data, fields, 'incapacitated');
    if (incapacitated > count)
        throw new Error(
            'Incapacitated sailors cannot exceed the number aboard.',
        );
    const sailors = { count, incapacitated };
    const detail = await confirmLoadChange(
        host,
        ship,
        { ...ship, sailors },
        changes,
    );
    return detail === null
        ? null
        : {
              scope: 'crew',
              watched: loadScopes,
              summary: 'Updated sailor headcount',
              detail,
              update: { 'system.sailors': sailors },
          };
}

function officerActorChoices(
    shipId: string | null,
    current: string,
): FieldChoice[] {
    const choices: FieldChoice[] = [];
    for (const actor of game.actors) {
        if (
            actor.id &&
            actor.id !== shipId &&
            actor.testUserPermission(game.user, 'OBSERVER')
        ) {
            choices.push({ value: actor.id, label: actor.name ?? actor.id });
        }
    }
    choices.sort((a, b) => a.label.localeCompare(b.label));
    if (current && !choices.some(({ value }) => value === current))
        choices.push({ value: current, label: 'Current link unavailable' });
    choices.unshift({ value: '', label: 'No linked Actor' });
    return choices;
}

export async function editShipRow(
    actor: foundry.documents.Actor,
    host: ShipApplication,
    section: ShipSection,
    rowId: string | undefined,
    isEditing: boolean,
): Promise<ShipChange | null> {
    const ship = snapshotShip(actor);
    const isAddingOfficer = section === 'officers' && !rowId;
    if (isAddingOfficer && !game.user.isGM) return null;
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
            if (!isEditing) return null;
            const row = ship.components.find((item) => item.id === rowId);
            if (row?.armamentType === 'weapon' || row?.armamentType === 'group')
                return null;
            const hasMass = !['hull', 'sails', 'helm'].includes(id);
            scope = 'ship';
            title = 'Ship component';
            const fields: EditorField[] = [
                field('name', 'Component', row?.name ?? '', {
                    isRequired: true,
                }),
                integer('maxHp', 'Maximum HP', row?.maxHp ?? 0),
                integer('ac', 'Armor Class', row?.ac ?? 0),
                integer('dt', 'Damage threshold', row?.dt ?? 0),
                ...(hasMass
                    ? [decimal('kg', 'Cargo mass (kg)', row?.kg ?? 0)]
                    : []),
            ];
            const data = await ask(host, title, fields);
            if (!data) return null;
            name = text(data, 'name', true);
            const maxHp = quantityAt(data, fields, 'maxHp');
            const next = {
                id,
                name,
                hp: Math.min(row?.hp ?? 0, maxHp),
                maxHp,
                ac: quantityAt(data, fields, 'ac'),
                dt: quantityAt(data, fields, 'dt'),
                kg: hasMass ? quantityAt(data, fields, 'kg') : (row?.kg ?? 0),
                armamentType: '' as const,
                groupId: '',
                stationId: '',
            };
            result = { ...ship, components: applyRow(ship.components, next) };
            detail = changedFields(fields, data);
            break;
        }
        case 'officers': {
            const row = ship.officers.find((item) => item.id === rowId);
            title = 'Officer or specialist';
            const fields = [
                field('actorId', 'Linked Actor', row?.actorId ?? '', {
                    kind: 'select',
                    choices: officerActorChoices(actor.id, row?.actorId ?? ''),
                }),
                isAddingOfficer
                    ? field('unlinkedName', 'Name', '', { isRequired: true })
                    : field('name', 'Name', row?.name ?? ''),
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
            ];
            const data = await ask(host, title, fields);
            if (!data) return null;
            const actorId = text(data, 'actorId');
            const linked = actorId ? game.actors.get(actorId) : undefined;
            if (
                actorId &&
                actorId !== row?.actorId &&
                (actorId === actor.id ||
                    !linked?.testUserPermission(game.user, 'OBSERVER'))
            )
                throw new Error(
                    'Choose an accessible world Actor or leave the link blank.',
                );
            name = isAddingOfficer
                ? (actorId ? linked?.name : text(data, 'unlinkedName')) || ''
                : text(data, 'name') || linked?.name || '';
            if (!name)
                throw new Error('Enter a name or choose a linked Actor.');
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
            ];
            const data = await ask(host, title, fields);
            if (!data) return null;
            name = isEditing ? text(data, 'name', true) : (row?.name ?? '');
            const stations = applyRow(ship.stations, {
                id,
                name,
                assigned: quantityAt(data, fields, 'assigned'),
                required: isEditing
                    ? quantityAt(data, fields, 'required')
                    : (row?.required ?? 0),
            });
            if (
                ship.combat?.isOpen &&
                stations.find((station) => station.id === id)?.assigned !==
                    (row?.assigned ?? 0)
            )
                throw new Error(
                    'Use Reassign crew on the Combat tab during a ship turn.',
                );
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
                    choices: CARGO_CATEGORIES.filter(
                        (value) => value !== 'Food' || row?.category === 'Food',
                    ).map((value) => ({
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
            const data = await ask(host, title, fields);
            if (!data) return null;
            name = text(data, 'name', true);
            const category = text(data, 'category', true);
            if (
                !CARGO_CATEGORIES.includes(category) ||
                (category === 'Food' && row?.category !== 'Food')
            )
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
            const data = await ask(host, title, fields);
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
        const confirmed = await confirmLoadChange(host, ship, result, detail);
        if (confirmed === null) return null;
        detail = confirmed;
    }
    return {
        scope,
        watched,
        isGmOnly: isAddingOfficer,
        summary: `${rowId ? 'Updated' : 'Added'} ${name}`,
        detail: detail || title,
        update: { [`system.${section}`]: result[section] },
    };
}

export async function removeShipRow(
    actor: foundry.documents.Actor,
    host: ShipApplication,
    section: ShipSection,
    id: string,
): Promise<ShipChange | null> {
    const ship = snapshotShip(actor);
    const row = ship[section].find((item) => item.id === id);
    const component =
        section === 'components'
            ? ship.components.find((item) => item.id === id)
            : undefined;
    if (
        !row ||
        (section === 'components' && ['hull', 'sails', 'helm'].includes(id))
    )
        return null;
    if (component?.armamentType === 'group') return null;
    const isWeapon = component?.armamentType === 'weapon';
    if (isWeapon && !game.user.isGM) return null;
    if (
        section === 'stations' &&
        ship.officers.some((officer) => officer.stationId === id)
    )
        throw new Error('Unassign the officer before removing this station.');
    if (
        section === 'stations' &&
        ship.components.some(
            (item) => item.armamentType === 'group' && item.stationId === id,
        )
    )
        throw new Error(
            'Unassign weapon groups before removing their station.',
        );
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
    const data = await ask(host, `Remove ${row.name}`, fields, load);
    if (!data) return null;
    const detail = [text(data, 'reason', true), load]
        .filter(Boolean)
        .join(' · ');
    return {
        scope,
        watched: isWeapon ? [...loadScopes, 'combat'] : loadScopes,
        isGmOnly: isWeapon,
        ...(isWeapon && ship.combat
            ? { relatedScopes: ['combat'] as const }
            : {}),
        summary: `Removed ${row.name}`,
        detail,
        update: {
            [`system.${section}`]: rows,
            ...(isWeapon && ship.combat
                ? {
                      'system.combat': {
                          ...ship.combat,
                          weapons: ship.combat.weapons.filter(
                              (weapon) => weapon.componentId !== id,
                          ),
                      },
                  }
                : {}),
        },
    };
}

export async function addShipNote(
    host: ShipApplication,
): Promise<ShipChange | null> {
    const data = await ask(host, 'Add a public note', [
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
