import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { type ServerOptions } from 'node:https';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { sqyreOrigin } from '@template/module-common';
import { endpoint } from './bridge-security.ts';

/** Use the existing Windows profile for the hosted bridge. Explicit paths take precedence. */
export function getSqyreEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
    const directory = join(
        env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'),
        'FoundryMCP',
    );
    return {
        FOUNDRY_MCP_ORIGIN: sqyreOrigin,
        FOUNDRY_MCP_TLS_CERT:
            env.FOUNDRY_MCP_TLS_CERT ?? join(directory, 'loopback-cert.pem'),
        FOUNDRY_MCP_TLS_KEY:
            env.FOUNDRY_MCP_TLS_KEY ?? join(directory, 'loopback-key.pem'),
        FOUNDRY_MCP_HTTP_TOKEN_FILE:
            env.FOUNDRY_MCP_HTTP_TOKEN_FILE ?? join(directory, 'codex-token'),
    };
}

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
