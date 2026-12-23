import { MODULE_ID } from '../../module-id.ts';
import { validateArmamentGroups } from '../combat/armament-state.ts';
import { snapshotShip } from './ship-editor.ts';
import { validateAssignments, validateLoad } from './ship-state.ts';
import { getShipState } from './ship-model.ts';
import {
    buildLogCorrectionUpdate,
    getLogCorrections,
} from './ship-log-corrections.ts';
import { type ShipUndo, type ShipUndoHistoryEntry } from './ship-undo.types.js';
import {
    type ShipChange,
    type ShipComponent,
    type ShipReceipt,
    type ShipScope,
    type ShipState,
    type ShipStation,
} from './ship.types.js';

export function readReceipts(actor: foundry.documents.Actor): ShipReceipt[] {
    const value: unknown = actor.getFlag(MODULE_ID, 'log');
    return value && typeof value === 'object'
        ? Object.values(value as Record<string, ShipReceipt>)
        : [];
}

export function readReceipt(
    actor: foundry.documents.Actor,
    id: string,
): ShipReceipt | undefined {
    const log: unknown = actor.getFlag(MODULE_ID, 'log');
    return log && typeof log === 'object' && Object.hasOwn(log, id)
        ? (log as Record<string, ShipReceipt>)[id]
        : undefined;
}

export function getRevertReceiptId(id: string): string {
    return `revert-${id}`;
}

export async function clearShipLog(
    actor: foundry.documents.Actor,
): Promise<void> {
    if (!actor.isOwner || !game.user.isGM)
        throw new Error('Only a GM can clear the ship log.');
    const updated = await actor.update({
        [`flags.${MODULE_ID}.log`]: new foundry.data.operators.ForcedDeletion(),
        [`flags.${MODULE_ID}.undo`]:
            new foundry.data.operators.ForcedDeletion(),
        'system.recent': [],
    });
    if (!updated) throw new Error('Foundry did not clear the ship log.');
}

function readShipValue(actor: foundry.documents.Actor, key: string): unknown {
    return (
        foundry.utils.getProperty(actor._source, key) ??
        foundry.utils.getProperty(actor, key) ??
        null
    );
}

export function hasMatchingRevisions(
    before: ShipState['revisions'],
    after: ShipState['revisions'],
    scopes: readonly ShipScope[],
): boolean {
    return scopes.every((scope) => before[scope] === after[scope]);
}

function readStoredUndoHistory(
    actor: foundry.documents.Actor,
): ShipUndoHistoryEntry[] | null {
    const value: unknown = actor.getFlag(MODULE_ID, 'undo');
    if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value) ||
        !('entries' in value) ||
        !value.entries ||
        typeof value.entries !== 'object'
    )
        return null;
    return Object.values(
        value.entries as Record<string, ShipUndoHistoryEntry>,
    ).sort((a, b) => b.at - a.at);
}

export function readUndoHistory(
    actor: foundry.documents.Actor,
): ShipUndoHistoryEntry[] {
    const stored = readStoredUndoHistory(actor);
    if (stored) return stored.slice(0, 10);
    const value: unknown = actor.getFlag(MODULE_ID, 'undo');
    const legacy =
        Array.isArray(value) && value.length === 1
            ? (value[0] as ShipUndo)
            : null;
    return readReceipts(actor)
        .sort((a, b) => b.at - a.at)
        .slice(0, 10)
        .map((receipt) => ({
            id: receipt.id,
            at: receipt.at,
            ...(legacy?.id === receipt.id
                ? { undo: legacy }
                : receipt.corrections?.length
                  ? { corrections: receipt.corrections }
                  : {}),
        }));
}

export function readUndo(
    actor: foundry.documents.Actor,
    id?: string,
): ShipUndo | null {
    const entries = readUndoHistory(actor);
    return (
        (id ? entries.find((entry) => entry.id === id) : entries[0])?.undo ??
        null
    );
}

export function getUndoCorrections(entry: ShipUndoHistoryEntry) {
    return entry.undo
        ? getLogCorrections(entry.undo)
        : (entry.corrections ?? []);
}

export function canUndoShipChange(
    actor: foundry.documents.Actor,
    undo: ShipUndo,
): boolean {
    const revisions = getShipState(actor).revisions;
    const watched =
        undo.watched ?? (Object.keys(undo.revisions) as ShipScope[]);
    for (const scope of watched) {
        if (scope !== 'note' && revisions[scope] !== undo.revisions[scope])
            return false;
    }
    return undo.changes.every(({ key, after: value }) => {
        const current = readShipValue(actor, key);
        const expected = { value };
        const actual = { value: current };
        return (
            !Object.keys(foundry.utils.diffObject(expected, actual)).length &&
            !Object.keys(foundry.utils.diffObject(actual, expected)).length
        );
    });
}

export async function commitShipChange(
    actor: foundry.documents.Actor,
    revisions: ShipState['revisions'],
    change: ShipChange,
    id: string,
): Promise<void> {
    if (!actor.isOwner)
        throw new Error('You no longer have permission to change this ship.');
    if (change.isGmOnly && !game.user.isGM)
        throw new Error('Only a GM can make this change.');
    const current = getShipState(actor);
    if (readReceipt(actor, id)) return;
    if (!hasMatchingRevisions(revisions, current.revisions, change.watched)) {
        throw new Error(
            'The ship changed while this dialog was open. Reopen it to review the current values.',
        );
    }
    if (change.undoOf) {
        const undo = readUndo(actor, change.undoOf);
        if (
            !undo ||
            undo.id !== change.undoOf ||
            !canUndoShipChange(actor, undo)
        )
            throw new Error(
                'The saved state changed. The previous operation cannot be safely undone.',
            );
    }
    const originalId = change.revertOf ?? change.undoOf;
    const original = originalId ? readReceipt(actor, originalId) : undefined;
    if (
        originalId &&
        (!original || readReceipt(actor, getRevertReceiptId(originalId)))
    )
        throw new Error('This log entry is no longer available to revert.');
    let update = change.update;
    if (change.revertOf && original) {
        const entry = readUndoHistory(actor).find(
            ({ id }) => id === original.id,
        );
        const corrections = entry ? getUndoCorrections(entry) : [];
        if (!corrections.length)
            throw new Error('This log entry has no reversible values.');
        update = buildLogCorrectionUpdate(corrections, (key) =>
            readShipValue(actor, key),
        );
        if (corrections.some((correction) => 'rowBefore' in correction)) {
            const next: ShipState = {
                ...snapshotShip(actor),
                ...Object.fromEntries(
                    Object.entries(update).map(([key, value]) => [
                        key.slice('system.'.length),
                        value,
                    ]),
                ),
            };
            validateLoad(current, next);
            if ('system.stations' in update) {
                validateAssignments(current, next.stations);
                if (
                    current.combat?.isOpen ||
                    next.officers.some(
                        (officer) =>
                            officer.stationId &&
                            !next.stations.some(
                                (station) => station.id === officer.stationId,
                            ),
                    )
                )
                    throw new Error(
                        'Review current station assignments before reverting this entry.',
                    );
            }
            if ('system.officers' in update) {
                const actorIds = new Set<string>();
                const stationIds = new Set<string>();
                for (const officer of next.officers) {
                    if (
                        (officer.actorId && actorIds.has(officer.actorId)) ||
                        (officer.stationId &&
                            (stationIds.has(officer.stationId) ||
                                !next.stations.some(
                                    (station) =>
                                        station.id === officer.stationId,
                                )))
                    )
                        throw new Error(
                            'Review current officer assignments before reverting this entry.',
                        );
                    if (officer.actorId) actorIds.add(officer.actorId);
                    if (officer.stationId) stationIds.add(officer.stationId);
                }
            }
        }
    }
    if (
        originalId &&
        ('system.components' in update || 'system.stations' in update)
    ) {
        // A historical correction may otherwise remove a group or station which
        // has acquired weapons since the original operation.
        validateArmamentGroups(
            (update['system.components'] as ShipComponent[] | undefined) ??
                current.components,
            (update['system.stations'] as ShipStation[] | undefined) ??
                current.stations,
        );
    }
    const receipt: ShipReceipt = {
        id,
        at: Date.now(),
        user: game.user.name ?? 'Unknown',
        scope: change.scope,
        previous: current.revisions[change.scope],
        summary: change.summary,
        detail: change.detail,
    };
    // Patch the receipt key, not the whole log, so simultaneous requests leave both
    // branches visible. The small recent list keeps Overview independent of log size.
    const scopes = [change.scope, ...(change.relatedScopes ?? [])];
    const updatedRevisions = Object.fromEntries(
        scopes.map((scope) => [`system.revisions.${scope}`, id]),
    );
    let undo: ShipUndo | null = null;
    if (change.scope !== 'note' && !originalId) {
        const changes = Object.entries(change.update).map(([key, after]) => ({
            key,
            before: foundry.utils.deepClone(readShipValue(actor, key)),
            after: foundry.utils.deepClone(after),
        }));
        undo = {
            id,
            scope: change.scope,
            summary: change.summary,
            revisions: {
                ...current.revisions,
                ...Object.fromEntries(scopes.map((scope) => [scope, id])),
            },
            relatedScopes: change.relatedScopes ?? [],
            watched: change.watched,
            changes,
        };
    }
    const stored = readStoredUndoHistory(actor);
    const history = stored ?? readUndoHistory(actor);
    const corrections = undo ? getLogCorrections(undo) : [];
    const entry: ShipUndoHistoryEntry = {
        id,
        at: receipt.at,
        ...(corrections.length
            ? {
                  corrections,
                  watched: change.watched,
                  relatedScopes: change.relatedScopes ?? [],
              }
            : undo
              ? { undo }
              : {}),
    };
    const historyUpdates: Record<string, unknown> = {};
    if (stored) {
        // Independent receipt keys preserve concurrent changes. Prune expired payloads
        // on each write, including any overlapping writes that briefly exceeded ten.
        historyUpdates[`flags.${MODULE_ID}.undo.entries.${id}`] = entry;
        for (const old of history.slice(9))
            historyUpdates[`flags.${MODULE_ID}.undo.entries.${old.id}`] =
                new foundry.data.operators.ForcedDeletion();
    } else {
        // Migrate old per-receipt corrections once, eliminating the unbounded storage.
        for (const old of readReceipts(actor)) {
            if (old.corrections !== undefined)
                historyUpdates[`flags.${MODULE_ID}.log.${old.id}.corrections`] =
                    new foundry.data.operators.ForcedDeletion();
        }
        historyUpdates[`flags.${MODULE_ID}.undo`] =
            new foundry.data.operators.ForcedReplacement({
                entries: Object.fromEntries(
                    [entry, ...history.slice(0, 9)].map((row) => [row.id, row]),
                ),
            });
    }
    const updated = await actor.update({
        ...update,
        ...historyUpdates,
        ...updatedRevisions,
        'system.recent': [receipt, ...current.recent.slice(0, 4)],
        [`flags.${MODULE_ID}.log.${id}`]: receipt,
    });
    if (!updated) throw new Error('Foundry did not save this change.');
}
