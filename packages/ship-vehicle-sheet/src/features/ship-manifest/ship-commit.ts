import { MODULE_ID } from '../../module-id.ts';
import { getShipState } from './ship-model.ts';
import {
    buildLogCorrectionUpdate,
    getLogCorrections,
} from './ship-log-corrections.ts';
import { type ShipUndo } from './ship-undo.types.js';
import {
    type ShipChange,
    type ShipReceipt,
    type ShipScope,
    type ShipState,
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

export function readUndo(actor: foundry.documents.Actor): ShipUndo | null {
    const value = actor.getFlag(MODULE_ID, 'undo');
    return Array.isArray(value) && value.length === 1
        ? (value[0] as ShipUndo)
        : null;
}

export function canUndoShipChange(
    actor: foundry.documents.Actor,
    undo: ShipUndo,
): boolean {
    const revisions = getShipState(actor).revisions;
    for (const [scope, id] of Object.entries(undo.revisions)) {
        if (scope !== 'note' && revisions[scope as ShipScope] !== id)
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
        const undo = readUndo(actor);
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
        const latest = readUndo(actor);
        const corrections =
            original.corrections ??
            (latest?.id === original.id ? getLogCorrections(latest) : []);
        if (!corrections.length)
            throw new Error('This log entry has no reversible values.');
        update = buildLogCorrectionUpdate(corrections, (key) =>
            readShipValue(actor, key),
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
            changes,
        };
    }
    const updated = await actor.update({
        ...update,
        ...updatedRevisions,
        'system.recent': [receipt, ...current.recent.slice(0, 4)],
        [`flags.${MODULE_ID}.log.${id}`]: undo
            ? { ...receipt, corrections: getLogCorrections(undo) }
            : receipt,
        ...(change.scope === 'note' || change.revertOf
            ? {}
            : { [`flags.${MODULE_ID}.undo`]: undo ? [undo] : [] }),
    });
    if (!updated) throw new Error('Foundry did not save this change.');
}
