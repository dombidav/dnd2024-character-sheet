import { type PCIdentity } from './vision.types.js';

export function isPCIdentity(
    identity: PCIdentity,
    pcActorIds: ReadonlySet<string>,
): boolean {
    if (identity.role === 'pc') return true;
    if (identity.role === 'npc') return false;
    return identity.actorId !== null && pcActorIds.has(identity.actorId);
}

export function canShareVision(
    isPC: boolean,
    isHidden: boolean,
    hasSight: boolean,
    isPreview: boolean,
): boolean {
    return isPC && !isHidden && hasSight && !isPreview;
}

export function shouldEnableNewTokenSight(
    isPC: boolean,
    hasExplicitSight: boolean,
): boolean {
    return isPC || hasExplicitSight;
}
