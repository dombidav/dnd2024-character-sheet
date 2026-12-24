import {
    bridgeUrl,
    pairedMessage,
    type FoundryStatus,
    type PairRequest,
} from '@template/module-common';
import { MODULE_ID } from '../../module-id.ts';
import { type FoundryGame } from '@template/foundry-core';

let activeSocket: WebSocket | undefined;
let handshakeTimer: ReturnType<typeof setTimeout> | undefined;
let removePageHide: (() => void) | undefined;

function disconnect(message?: string): void {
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

export function isLocalGm(current: FoundryGame): boolean {
    return (
        current.user.isGM &&
        location.protocol === 'http:' &&
        (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    );
}

function pair(code: string): void {
    if (!isLocalGm(game)) return;
    if (!/^[0-9a-f]{32}$/.test(code)) {
        ui.notifications.error(
            'Pairing code must be 32 lowercase hexadecimal characters.',
        );
        return;
    }
    disconnect();
    let socket: WebSocket;
    try {
        socket = new WebSocket(bridgeUrl);
    } catch {
        ui.notifications.error('Unable to open the local MCP connection.');
        return;
    }
    activeSocket = socket;
    handshakeTimer = setTimeout(() => {
        if (activeSocket !== socket) return;
        disconnect();
        ui.notifications.error('Local bridge pairing timed out.');
    }, 5000);
    socket.addEventListener(
        'open',
        () => {
            if (activeSocket !== socket) return;
            if (!game.user.isGM) {
                disconnect();
                return;
            }
            const request: PairRequest = {
                type: 'pair',
                version: 1,
                code,
                status: getStatus(),
            };
            socket.send(JSON.stringify(request));
            code = '';
        },
        { once: true },
    );
    socket.addEventListener('message', (event) => {
        if (activeSocket !== socket) return;
        if (handshakeTimer === undefined || event.data !== pairedMessage) {
            disconnect();
            ui.notifications.error(
                'The local bridge returned an invalid pairing response.',
            );
            return;
        }
        clearTimeout(handshakeTimer);
        handshakeTimer = undefined;
        ui.notifications.info('Paired with the local bridge.');
    });
    socket.addEventListener(
        'error',
        () => {
            if (activeSocket !== socket) return;
            disconnect();
            ui.notifications.error('Could not connect to the local bridge.');
        },
        { once: true },
    );
    socket.addEventListener(
        'close',
        () => {
            if (activeSocket !== socket) return;
            const wasPaired = handshakeTimer === undefined;
            disconnect();
            if (wasPaired) ui.notifications.info('Local bridge disconnected.');
            else
                ui.notifications.error(
                    'Pairing failed. Check the code and local server.',
                );
        },
        { once: true },
    );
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
                    '<p>Pair with the local bridge using a one-time code.</p><label>Pairing code <input name="code" type="password" autocomplete="off"></label>',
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
                            if (code.length > 0) pair(code);
                            else
                                ui.notifications.error(
                                    'Enter the one-time pairing code.',
                                );
                        },
                    },
                    {
                        action: 'disconnect',
                        label: 'Disconnect',
                        callback: () =>
                            disconnect('Disconnected from the local bridge.'),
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
}
