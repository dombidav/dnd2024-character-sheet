import { parseGrant, type PairingGrant } from '@template/module-common';
import { MODULE_ID } from '../../module-id.ts';

function key(): string {
    return `${MODULE_ID}:grant:${game.world.id}:${game.user.id}`;
}

export function readGrant(): PairingGrant | undefined {
    try {
        const saved = localStorage.getItem(key());
        if (!saved) return;
        const grant = parseGrant(saved);
        if (!grant) localStorage.removeItem(key());
        return grant;
    } catch {
        // Storage may be disabled in the current browser profile.
        return;
    }
}

export function hasUpdatedGrant(grant?: PairingGrant): boolean {
    try {
        if (grant) localStorage.setItem(key(), JSON.stringify(grant));
        else localStorage.removeItem(key());
        return true;
    } catch {
        return false;
    }
}
