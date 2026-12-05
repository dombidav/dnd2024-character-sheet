import { MODULE_ID } from '../../module-id.ts';
import { getShipState } from './ship-model.ts';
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

export function hasMatchingRevisions(
    before: ShipState['revisions'],
    after: ShipState['revisions'],
    scopes: readonly ShipScope[],
): boolean {
    return scopes.every((scope) => before[scope] === after[scope]);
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
    const log: unknown = actor.getFlag(MODULE_ID, 'log');
    if (log && typeof log === 'object' && Object.hasOwn(log, id)) return;
    if (!hasMatchingRevisions(revisions, current.revisions, change.watched)) {
        throw new Error(
            'The ship changed while this dialog was open. Reopen it to review the current values.',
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
    const updated = await actor.update({
        ...change.update,
        [`system.revisions.${change.scope}`]: id,
        'system.recent': [receipt, ...current.recent.slice(0, 4)],
        [`flags.${MODULE_ID}.log.${id}`]: receipt,
    });
    if (!updated) throw new Error('Foundry did not save this change.');
}
