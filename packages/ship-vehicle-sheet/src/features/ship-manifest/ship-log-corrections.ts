import {
    type ShipLogCorrection,
    type ShipLogValue,
    type ShipUndo,
} from './ship-undo.types.js';

const rowPaths = new Set([
    'system.components',
    'system.officers',
    'system.stations',
    'system.cargo',
    'system.passengers',
    'system.rations',
]);

function isValue(value: unknown): value is ShipLogValue {
    return (
        value === null ||
        typeof value === 'string' ||
        typeof value === 'boolean' ||
        (typeof value === 'number' && Number.isFinite(value))
    );
}

function isRow(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function getLogCorrections(undo: ShipUndo): ShipLogCorrection[] {
    const isShot =
        undo.scope === 'combat' && undo.relatedScopes.includes('cargo');
    const corrections: ShipLogCorrection[] = [];
    for (const { key, before, after } of undo.changes) {
        // Refunding a shot restores its ammunition without reopening the firing
        // action, releasing its crew, or discarding published roll results.
        if (isShot && key !== 'system.cargo') continue;
        if (key === 'system.sailors' && isRow(before) && isRow(after)) {
            for (const field of ['count', 'incapacitated']) {
                const oldValue = before[field];
                const newValue = after[field];
                if (!isValue(oldValue) || !isValue(newValue)) return [];
                if (oldValue !== newValue)
                    corrections.push({
                        key: `${key}.${field}`,
                        before: oldValue,
                        after: newValue,
                    });
            }
        } else if (
            rowPaths.has(key) &&
            Array.isArray(before) &&
            Array.isArray(after)
        ) {
            if (before.length !== after.length) return [];
            for (let index = 0; index < before.length; index += 1) {
                const oldRow: unknown = before[index];
                const newRow: unknown = after[index];
                if (
                    !isRow(oldRow) ||
                    !isRow(newRow) ||
                    typeof oldRow.id !== 'string' ||
                    oldRow.id !== newRow.id
                )
                    return [];
                for (const field of Object.keys(newRow)) {
                    if (field === 'id' || (isShot && field !== 'quantity'))
                        continue;
                    const oldValue = oldRow[field];
                    const newValue = newRow[field];
                    if (oldValue === newValue) continue;
                    if (!isValue(oldValue) || !isValue(newValue)) return [];
                    corrections.push({
                        key,
                        rowId: oldRow.id,
                        field,
                        before: oldValue,
                        after: newValue,
                    });
                }
            }
        } else if (
            isValue(before) &&
            isValue(after) &&
            (key === 'name' ||
                (key.startsWith('system.') &&
                    ![
                        'system.combat',
                        'system.maintenance',
                        'system.voyage',
                        'system.rationSettledDay',
                    ].includes(key)))
        ) {
            if (before !== after) corrections.push({ key, before, after });
        } else {
            // Structural and compound operations still have the existing
            // latest-operation review where their complete state can be checked.
            return [];
        }
    }
    return corrections;
}

function opposite(
    correction: ShipLogCorrection,
    current: unknown,
): ShipLogValue {
    const { key, field, before, after } = correction;
    const isTreasury = key.startsWith('system.treasury.');
    const isHp = key === 'system.components' && field === 'hp';
    const isStock =
        (key === 'system.cargo' && field === 'quantity') ||
        (key === 'system.rations' && field === 'portions');
    if (
        (isTreasury || isHp || isStock) &&
        typeof current === 'number' &&
        typeof before === 'number' &&
        typeof after === 'number'
    ) {
        const next = current + (before - after);
        const max = isTreasury ? Number.MAX_SAFE_INTEGER : 1_000_000_000;
        if (!Number.isFinite(next) || next < 0 || next > max)
            throw new Error(
                'Reverting would take a value outside its allowed range.',
            );
        return next;
    }
    if (current !== after)
        throw new Error(
            'A value was changed again. Review the current values before reverting this entry.',
        );
    return before;
}

export function buildLogCorrectionUpdate(
    corrections: readonly ShipLogCorrection[],
    read: (key: string) => unknown,
): Record<string, unknown> {
    const update: Record<string, unknown> = {};
    for (const correction of corrections) {
        const { key, rowId, field } = correction;
        if (rowId === undefined || field === undefined) {
            update[key] = opposite(correction, read(key));
            continue;
        }
        const rows = update[key] ?? read(key);
        if (!Array.isArray(rows))
            throw new Error('The original row is no longer available.');
        const index = rows.findIndex(
            (row: unknown) => isRow(row) && row.id === rowId,
        );
        const row: unknown = rows[index];
        if (!isRow(row))
            throw new Error('The original row is no longer available.');
        const next = opposite(correction, row[field]);
        const updatedRows = update[key] ? rows : rows.slice();
        updatedRows[index] = { ...row, [field]: next };
        update[key] = updatedRows;
    }
    if (Array.isArray(update['system.components'])) {
        for (const row of update['system.components'] as unknown[]) {
            if (
                isRow(row) &&
                typeof row.hp === 'number' &&
                typeof row.maxHp === 'number' &&
                row.hp > row.maxHp
            )
                throw new Error('Reverting would set HP above its maximum.');
        }
    }
    if (
        'system.sailors.count' in update ||
        'system.sailors.incapacitated' in update
    ) {
        const count =
            update['system.sailors.count'] ?? read('system.sailors.count');
        const incapacitated =
            update['system.sailors.incapacitated'] ??
            read('system.sailors.incapacitated');
        if (
            typeof count === 'number' &&
            typeof incapacitated === 'number' &&
            incapacitated > count
        )
            throw new Error(
                'Reverting would leave more incapacitated sailors than sailors aboard.',
            );
    }
    return update;
}
