import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { type ServerOptions } from 'node:https';
import { sqyreOrigin } from '@template/module-common';
import { endpoint } from './bridge-security.ts';

/** Load the loopback certificate before binding. Never fall back to plaintext. */
export function getTlsOptions(
    env: NodeJS.ProcessEnv,
): ServerOptions | undefined {
    if (env.FOUNDRY_MCP_ORIGIN !== sqyreOrigin) return;
    const certPath = env.FOUNDRY_MCP_TLS_CERT;
    const keyPath = env.FOUNDRY_MCP_TLS_KEY;
    if (!certPath || !keyPath) {
        throw new Error(
            'Sqyre requires FOUNDRY_MCP_TLS_CERT and FOUNDRY_MCP_TLS_KEY.',
        );
    }

    const cert = readFileSync(certPath);
    const certificate = new X509Certificate(cert);
    if (!certificate.checkIP(endpoint.hostname)) {
        throw new Error('The local TLS certificate must cover 127.0.0.1.');
    }
    const now = Date.now();
    if (
        now < certificate.validFromDate.getTime() ||
        now >= certificate.validToDate.getTime()
    ) {
        throw new Error(
            'The local TLS certificate is outside its validity period.',
        );
    }
    return { cert, key: readFileSync(keyPath), minVersion: 'TLSv1.2' };
}
