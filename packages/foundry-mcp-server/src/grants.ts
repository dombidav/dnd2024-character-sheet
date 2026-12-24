import {
    createHash,
    randomBytes,
    randomUUID,
    timingSafeEqual,
} from 'node:crypto';
import {
    existsSync,
    readFileSync,
    renameSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import {
    grantLifetime,
    type GrantRequest,
    type PairingGrant,
} from '@template/module-common';

function digest(token: string): Buffer {
    return createHash('sha256').update(token).digest();
}

/** One remembered browser per local bridge. Only the digest is stored on disk. */
export class GrantStore {
    private readonly path: string;

    constructor(directory: string) {
        this.path = join(directory, 'pairing-grant.json');
    }

    issue(origin: string, worldId: string, userId: string): PairingGrant {
        const token = randomBytes(32).toString('hex');
        const expiresAt = Date.now() + grantLifetime;
        const temporary = `${this.path}.${randomUUID()}.tmp`;
        const data = {
            origin,
            worldId,
            userId,
            expiresAt,
            digest: digest(token).toString('hex'),
        };
        try {
            writeFileSync(temporary, JSON.stringify(data), {
                flag: 'wx',
                mode: 0o600,
            });
            renameSync(temporary, this.path);
        } catch (error) {
            rmSync(temporary, { force: true });
            throw error;
        }
        return { token, expiresAt };
    }

    isValid(origin: string, request: GrantRequest): boolean {
        if (!existsSync(this.path)) return false;
        const data: unknown = JSON.parse(readFileSync(this.path, 'utf8'));
        if (
            !data ||
            typeof data !== 'object' ||
            !('expiresAt' in data) ||
            typeof data.expiresAt !== 'number' ||
            !Number.isSafeInteger(data.expiresAt) ||
            data.expiresAt <= Date.now() ||
            data.expiresAt > Date.now() + grantLifetime ||
            !('digest' in data) ||
            typeof data.digest !== 'string' ||
            !/^[a-f0-9]{64}$/.test(data.digest) ||
            !('origin' in data) ||
            data.origin !== origin ||
            !('worldId' in data) ||
            data.worldId !== request.status.worldId ||
            !('userId' in data) ||
            data.userId !== request.userId
        )
            return false;
        return timingSafeEqual(
            digest(request.token),
            Buffer.from(data.digest, 'hex'),
        );
    }

    revoke(): void {
        rmSync(this.path, { force: true });
    }
}
