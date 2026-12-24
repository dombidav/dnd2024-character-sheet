import {
    bridgeForOrigin,
    grantRejected,
    parseGrant,
    pairedMessage,
    type FoundryStatus,
    type PairRequest,
    type GrantRequest,
} from '@template/module-common';
import { MODULE_ID } from '../../module-id.ts';
import { collectDiagnostics } from '../diagnostics/collector.ts';
import { attachBridge, enableSocketWrites } from '../bridge/bridge.ts';
import { readGrant, hasUpdatedGrant } from './grant.ts';

let activeSocket: WebSocket | undefined;
let handshakeTimer: ReturnType<typeof setTimeout> | undefined;
let removePageHide: (() => void) | undefined;
let stopDiagnostics: (() => void) | undefined;
let stopBridge: (() => void) | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
const retryDelays = [1000, 3000, 10000, 30000];

function disconnect(message?: string): void {
    if (retryTimer !== undefined) clearTimeout(retryTimer);
    retryTimer = undefined;
    stopDiagnostics?.();
    stopDiagnostics = undefined;
    stopBridge?.();
    stopBridge = undefined;
    if (handshakeTimer !== undefined) clearTimeout(handshakeTimer);
    handshakeTimer = undefined;
    const socket = activeSocket;
    activeSocket = undefined;
    if (socket && socket.readyState < WebSocket.CLOSING)
        socket.close(1000, 'Disconnected by GM');
    removePageHide?.();
    removePageHide = undefined;
    if (message) ui.notifications.info(message);
}

function getStatus(): FoundryStatus {
    return {
        worldId: game.world.id,
        systemId: game.system.id,
        foundryVersion: game.version,
        moduleVersion: game.modules.get(MODULE_ID)?.version ?? 'unknown',
    };
}

function forgetPairing(): void {
    const grant = readGrant();
    const hasRemovedGrant = !grant || hasUpdatedGrant();
    const socket = activeSocket;
    if (socket?.readyState === WebSocket.OPEN && stopDiagnostics) {
        stopDiagnostics();
        stopDiagnostics = undefined;
        socket.send('{"type":"disconnect","version":1}');
    } else if (grant) {
        // The server may have restarted while this tab was disconnected.
        const url = bridgeForOrigin(location.origin);
        if (url) {
            let revoke: WebSocket;
            try {
                revoke = new WebSocket(url);
            } catch {
                disconnect('Disconnected from the local bridge.');
                ui.notifications.warn(
                    'The local server could not be reached to revoke the pairing.',
                );
                return;
            }
            const timeout = setTimeout(() => revoke.close(), 5000);
            revoke.addEventListener('close', () => clearTimeout(timeout), {
                once: true,
            });
            revoke.addEventListener(
                'open',
                () => {
                    const request: GrantRequest = {
                        type: 'revoke',
                        version: 1,
                        token: grant.token,
                        userId: game.user.id,
                        status: getStatus(),
                    };
                    revoke.send(JSON.stringify(request));
                    revoke.close();
                },
                { once: true },
            );
        }
    }
    disconnect('Disconnected from the local bridge.');
    if (!hasRemovedGrant)
        ui.notifications.error(
            'Unable to clear the saved pairing in this browser.',
        );
}

function reconnect(attempt = 0): void {
    const grant = readGrant();
    if (!grant || !game.user.isGM || activeSocket) return;
    connect(
        {
            type: 'resume',
            version: 1,
            token: grant.token,
            userId: game.user.id,
            status: getStatus(),
        },
        attempt,
    );
}

function pair(code: string, shouldRemember: boolean): void {
    if (!game.user.isGM) return;
    if (activeSocket) {
        ui.notifications.info(
            'Disconnect the existing bridge before pairing again.',
        );
        return;
    }
    if (!/^[0-9a-f]{32}$/.test(code)) {
        ui.notifications.error(
            'Pairing code must be 32 lowercase hexadecimal characters.',
        );
        return;
    }
    const request: PairRequest = {
        type: 'pair',
        version: 1,
        code,
        status: getStatus(),
    };
    if (shouldRemember) request.rememberFor = game.user.id;
    connect(request, 0);
}

function connect(request: PairRequest | GrantRequest, attempt: number): void {
    const bridgeUrl = bridgeForOrigin(location.origin);
    if (!bridgeUrl) return;
    disconnect();
    const isResume = request.type === 'resume';
    const shouldRemember = request.type === 'pair' && !!request.rememberFor;
    function onFailure(message: string): void {
        const wasPaired = !!stopDiagnostics;
        disconnect();
        const next = wasPaired ? 0 : attempt;
        const delay = retryDelays[next];
        if ((isResume || wasPaired) && delay !== undefined && readGrant()) {
            retryTimer = setTimeout(() => reconnect(next + 1), delay);
            watchPageHide();
        } else if (wasPaired)
            ui.notifications.info('Local bridge disconnected.');
        else ui.notifications.error(message);
    }
    let socket: WebSocket;
    try {
        socket = new WebSocket(bridgeUrl);
    } catch {
        onFailure('Unable to open the local MCP connection.');
        return;
    }
    activeSocket = socket;
    handshakeTimer = setTimeout(() => {
        if (activeSocket !== socket) return;
        onFailure('Local bridge pairing timed out.');
    }, 5000);
    socket.addEventListener(
        'open',
        () => {
            if (activeSocket !== socket) return;
            if (!game.user.isGM) {
                disconnect();
                return;
            }
            if (
                request.type === 'resume' &&
                readGrant()?.token !== request.token
            ) {
                disconnect();
                return;
            }
            socket.send(JSON.stringify(request));
            if (request.type === 'pair') request.code = '';
        },
        { once: true },
    );
    socket.addEventListener('message', (event) => {
        if (activeSocket !== socket) return;
        if (handshakeTimer === undefined) return;
        if (isResume && event.data === grantRejected) {
            hasUpdatedGrant();
            disconnect();
            ui.notifications.warn(
                'Saved pairing is no longer valid. Enter a new code.',
            );
            return;
        }
        const grant =
            shouldRemember && typeof event.data === 'string'
                ? parseGrant(event.data)
                : undefined;
        if (
            handshakeTimer === undefined ||
            (shouldRemember ? !grant : event.data !== pairedMessage)
        ) {
            disconnect();
            ui.notifications.error(
                'The local bridge returned an invalid pairing response.',
            );
            return;
        }
        clearTimeout(handshakeTimer);
        handshakeTimer = undefined;
        if (!isResume && (grant || readGrant()) && !hasUpdatedGrant(grant)) {
            socket.send('{"type":"disconnect","version":1}');
            disconnect();
            ui.notifications.error(
                'Could not update the saved pairing in this browser.',
            );
            return;
        }
        try {
            socket.send(
                JSON.stringify({
                    type: 'actor-types',
                    types: game.documentTypes.Actor ?? [],
                }),
            );
            stopDiagnostics = collectDiagnostics(socket);
            stopBridge = attachBridge(socket);
        } catch {
            disconnect();
            ui.notifications.error(
                'Unable to start local diagnostic collection.',
            );
            return;
        }
        ui.notifications.info('Paired with the local bridge.');
    });
    socket.addEventListener(
        'error',
        () => {
            if (activeSocket !== socket) return;
            onFailure(
                'Could not connect to the local bridge. Check the server, browser permissions and TLS certificate.',
            );
        },
        { once: true },
    );
    socket.addEventListener(
        'close',
        () => {
            if (activeSocket !== socket) return;
            onFailure('Pairing failed. Check the code and local server.');
        },
        { once: true },
    );
    watchPageHide();
}

function watchPageHide(): void {
    const onPageHide = () => disconnect();
    window.addEventListener('pagehide', onPageHide, { once: true });
    removePageHide = () => window.removeEventListener('pagehide', onPageHide);
}

/** Registers the native Foundry settings menu for explicit pairing actions. */
export function registerPairingMenu(): void {
    class PairingMenu extends foundry.applications.api.DialogV2 {
        constructor(options: object = {}) {
            super({
                ...options,
                window: { title: 'Foundry MCP Bridge' },
                content:
                    '<p>Pairing records errors and warnings on the local computer until disconnected.</p><label>Pairing code <input name="code" type="password" autocomplete="off"></label><label><input type="checkbox" name="remember"> Remember this GM and world in this browser for seven days</label>',
                buttons: [
                    {
                        action: 'pair',
                        label: 'Pair',
                        default: true,
                        callback: (
                            _event: PointerEvent | SubmitEvent,
                            button: HTMLButtonElement,
                        ) => {
                            const input =
                                button.form?.querySelector<HTMLInputElement>(
                                    'input[name="code"]',
                                );
                            const code = input?.value ?? '';
                            if (input) input.value = '';
                            if (code.length > 0)
                                pair(
                                    code,
                                    button.form?.querySelector<HTMLInputElement>(
                                        'input[name="remember"]',
                                    )?.checked === true,
                                );
                            else if (readGrant()) reconnect();
                            else
                                ui.notifications.error(
                                    'Enter the one-time pairing code.',
                                );
                        },
                    },
                    {
                        action: 'disconnect',
                        label: 'Disconnect',
                        callback: forgetPairing,
                    },
                    {
                        action: 'enable-writes',
                        label: 'Enable writes for 10 minutes',
                        callback: () => {
                            if (!activeSocket) return;
                            try {
                                const expiresAt =
                                    enableSocketWrites(activeSocket);
                                ui.notifications.info(
                                    `Bridge writes enabled until ${new Date(expiresAt).toLocaleTimeString()}.`,
                                );
                            } catch (error) {
                                ui.notifications.warn(
                                    error instanceof Error
                                        ? error.message
                                        : 'Could not enable bridge writes.',
                                );
                            }
                        },
                    },
                ],
            });
        }
    }
    game.settings.registerMenu(MODULE_ID, 'pairing', {
        name: 'Local MCP bridge',
        label: 'Pair or disconnect',
        hint: 'Manually pair this GM client with the local MCP bridge.',
        icon: 'fa-solid fa-link',
        type: PairingMenu,
        restricted: true,
    });
    reconnect();
}
