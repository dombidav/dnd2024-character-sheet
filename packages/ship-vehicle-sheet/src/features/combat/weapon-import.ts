import {
    commitShipChange,
    hasMatchingRevisions,
} from '../ship-manifest/ship-commit.ts';
import { getShipState } from '../ship-manifest/ship-model.ts';
import { loadTotals, validateLoad } from '../ship-manifest/ship-state.ts';
import { getOwnedWeapon, SHIP_WEAPON_TYPE } from './weapon-item.ts';
import {
    createOwnedWeapon,
    mountWeapon,
    previewWeaponLoad,
} from './weapon-mount.ts';

/** Prepare a single-use import without opening or rendering a ship sheet. */
export function prepareWeaponImport(
    actor: foundry.documents.Actor,
    source: foundry.documents.Item,
    groupId?: string,
) {
    function checkAccess() {
        if (
            !game.user.isGM ||
            !actor.isOwner ||
            actor.isToken ||
            !source.pack ||
            source.actor ||
            source.type !== SHIP_WEAPON_TYPE
        )
            throw new Error(
                'A GM must import a compendium weapon onto a world ship.',
            );
    }
    checkAccess();
    const { ship, next, preview: weapon } = previewWeaponLoad(actor, source);
    validateLoad(ship, next);
    const group = groupId
        ? ship.components.find(
              (row) => row.armamentType === 'group' && row.id === groupId,
          )
        : undefined;
    if (groupId !== undefined && !group)
        throw new Error('The target weapon group is no longer available.');
    const beforeKg = loadTotals(ship).total;
    const afterKg = loadTotals(next).total;
    const revisions = { ...ship.revisions };
    const sourceSnapshot = JSON.stringify(source.toObject());
    let hasCommitted = false;
    return {
        preview: {
            actorUuid: actor.uuid,
            sourceUuid: source.uuid,
            weapon: weapon.name,
            destination: group ? 'armament' : 'cargo',
            groupId,
            groupName: group?.name,
            beforeKg,
            afterKg,
            capacityKg: ship.capacityKg,
        },
        async commit() {
            if (hasCommitted)
                throw new Error('This import has already been used.');
            hasCommitted = true;
            checkAccess();
            const current = getShipState(actor);
            if (
                !hasMatchingRevisions(revisions, current.revisions, [
                    'ship',
                    'crew',
                    'cargo',
                    'rations',
                    'combat',
                ]) ||
                loadTotals(current).total !== beforeKg ||
                current.capacityKg !== ship.capacityKg ||
                JSON.stringify(source.toObject()) !== sourceSnapshot
            )
                throw new Error(
                    'The ship or weapon changed. Prepare a new import.',
                );
            const item = await createOwnedWeapon(
                actor,
                source,
                weapon.definition,
            );
            if (groupId) {
                try {
                    const change = mountWeapon(
                        getShipState(actor),
                        getOwnedWeapon(item),
                        groupId,
                    );
                    if (change)
                        await commitShipChange(
                            actor,
                            revisions,
                            change,
                            foundry.utils.randomID(),
                        );
                } catch {
                    // The embedded document has already been created. Report its identity
                    // so a caller can inspect the mount before attempting any recovery.
                    return {
                        status: 'partial',
                        itemUuid: item.uuid,
                        groupId,
                        message:
                            'Weapon created. Verify the mount before retrying. Do not import it again.',
                    };
                }
            }
            return {
                status: 'created',
                itemUuid: item.uuid,
                groupId,
                loadKg: loadTotals(getShipState(actor)).total,
            };
        },
    };
}
