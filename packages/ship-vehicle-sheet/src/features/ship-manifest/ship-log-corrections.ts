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

function isSavedRow(
    value: unknown,
): value is Record<string, ShipLogValue> & { id: string } {
    return (
        isRow(value) &&
        typeof value.id === 'string' &&
        Object.values(value).every(isValue)
    );
}

function areRowsEqual(
    before: Record<string, unknown>,
    after: Record<string, unknown>,
): boolean {
    return (
        Object.keys(before).length === Object.keys(after).length &&
        Object.keys(before).every(
            (key) => Object.hasOwn(after, key) && before[key] === after[key],
        )
    );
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
            if (before.length !== after.length) {
                if (isShot) return [];
                const oldRows = before.filter(isSavedRow);
                const newRows = after.filter(isSavedRow);
                if (
                    oldRows.length !== before.length ||
                    newRows.length !== after.length
                )
                    return [];
                const oldById = new Map(oldRows.map((row) => [row.id, row]));
                const newById = new Map(newRows.map((row) => [row.id, row]));
                if (
                    oldById.size !== oldRows.length ||
                    newById.size !== newRows.length
                )
                    return [];
                for (const [index, row] of oldRows.entries()) {
                    const next = newById.get(row.id);
                    if (!next)
                        corrections.push({
                            key,
                            rowId: row.id,
                            rowBefore: row,
                            rowAfter: null,
                            index,
                        });
                    else if (!areRowsEqual(row, next)) return [];
                }
                for (const [index, row] of newRows.entries()) {
                    if (!oldById.has(row.id))
                        corrections.push({
                            key,
                            rowId: row.id,
                            rowBefore: null,
                            rowAfter: row,
                            index,
                        });
                }
                continue;
            }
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
            // Compound operations use the saved state review when individual
            // corrections cannot safely represent the entire operation.
            return [];
        }
    }
    return corrections;
}

function opposite(
    correction: Extract<ShipLogCorrection, { before: ShipLogValue }>,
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
        if ('rowBefore' in correction) {
            const { key, rowId, rowBefore, rowAfter, index } = correction;
            const rows = update[key] ?? read(key);
            if (!Array.isArray(rows))
                throw new Error('The original row is no longer available.');
            const currentIndex = rows.findIndex(
                (row: unknown) => isRow(row) && row.id === rowId,
            );
            const current: unknown = rows[currentIndex];
            if (
                rowAfter
                    ? !isRow(current) || !areRowsEqual(rowAfter, current)
                    : currentIndex !== -1
            )
                throw new Error(
                    'The original row was changed again. Review the current values before reverting this entry.',
                );
            const updatedRows = rows.slice();
            if (rowBefore)
                updatedRows.splice(
                    Math.min(index, updatedRows.length),
                    0,
                    rowBefore,
                );
            else updatedRows.splice(currentIndex, 1);
            update[key] = updatedRows;
            continue;
        }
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
