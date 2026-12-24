import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    bridgeUrl,
    pairedMessage,
    parsePairRequest,
} from '@template/module-common';
import { onReady } from '../../../src/lifecycle.ts';

class MockSocket {
    static CLOSING = 2;
    static instances: MockSocket[] = [];
    readyState = 0;
    listeners = new Map<string, EventListener[]>();
    constructor(readonly url: string) {
        MockSocket.instances.push(this);
    }
    send = vi.fn();
    close = vi.fn();
    addEventListener(
        type: string,
        listener: EventListenerOrEventListenerObject,
    ): void {
        const current = this.listeners.get(type) ?? [];
        current.push(listener as EventListener);
        this.listeners.set(type, current);
    }
    emit(type: string, event: Event = new Event(type)): void {
        for (const listener of this.listeners.get(type) ?? []) listener(event);
    }
}

function prepare(isGM = true, hostname = 'localhost') {
    let menuOptions: Record<string, unknown> | undefined;
    let dialogOptions: Record<string, unknown> | undefined;
    class MockDialog {
        constructor(options: Record<string, unknown>) {
            dialogOptions = options;
        }
    }
    const settings = {
        registerMenu: vi.fn((_id, _key, options) => {
            menuOptions = options;
        }),
    };
    const notifications = { info: vi.fn(), error: vi.fn() };
    vi.stubGlobal('foundry', {
        applications: { api: { DialogV2: MockDialog } },
    });
    vi.stubGlobal('game', {
        user: { isGM },
        settings,
        world: { id: 'world' },
        system: { id: 'dnd5e' },
        version: '14.370',
        modules: { get: () => ({ version: '0.0.0' }) },
    });
    vi.stubGlobal('ui', { notifications });
    vi.stubGlobal('location', { protocol: 'http:', hostname });
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('WebSocket', MockSocket);
    onReady();
    return {
        settings,
        notifications,
        getMenuOptions: () => menuOptions,
        getDialogOptions: () => dialogOptions,
    };
}

afterEach(() => {
    MockSocket.instances = [];
    vi.unstubAllGlobals();
});

describe('Foundry MCP pairing controls', () => {
    it('does no work before the world is ready except register one hook', async () => {
        const once = vi.fn();
        vi.stubGlobal('Hooks', { once });
        await import('../../../src/main.ts');
        expect(once).toHaveBeenCalledExactlyOnceWith('ready', onReady);
    });

    it('keeps the menu unavailable to players and remote worlds', () => {
        expect(prepare(false).settings.registerMenu).not.toHaveBeenCalled();
        expect(
            prepare(true, 'example.org').settings.registerMenu,
        ).not.toHaveBeenCalled();
    });
    it('registers a GM-only settings menu without connecting on load', () => {
        const { settings } = prepare();
        MockSocket.instances = [];
        expect(settings.registerMenu).toHaveBeenCalledWith(
            'foundry-mcp',
            'pairing',
            expect.objectContaining({
                restricted: true,
                label: 'Pair or disconnect',
            }),
        );
        expect(MockSocket.instances).toHaveLength(0);
    });

    it('pairs only after the explicit button, sends status, and clears the code field', () => {
        const { getMenuOptions, getDialogOptions, notifications } = prepare();
        MockSocket.instances = [];
        const options = getMenuOptions() as { type: new () => unknown };
        new options.type();
        const dialogOptions = getDialogOptions() as {
            buttons: Array<{
                action: string;
                callback: (event: Event, button: HTMLButtonElement) => void;
            }>;
        };
        expect(MockSocket.instances).toHaveLength(0);
        const pairButton = dialogOptions.buttons.find(
            (button) => button.action === 'pair',
        );
        expect(pairButton).toBeDefined();
        const input = { value: '0123456789abcdef0123456789abcdef' };
        const button = {
            form: { querySelector: () => input },
        } as unknown as HTMLButtonElement;
        pairButton?.callback(new Event('click'), button);
        expect(input.value).toBe('');
        expect(MockSocket.instances).toHaveLength(1);
        expect(MockSocket.instances[0]).toBeDefined();
        MockSocket.instances[0]?.emit('open');
        expect(MockSocket.instances[0]?.send).toHaveBeenCalledWith(
            JSON.stringify({
                type: 'pair',
                version: 1,
                code: '0123456789abcdef0123456789abcdef',
                status: {
                    worldId: 'world',
                    systemId: 'dnd5e',
                    foundryVersion: '14.370',
                    moduleVersion: '0.0.0',
                },
            }),
        );
        MockSocket.instances[0]?.emit(
            'message',
            Object.assign(new Event('message'), { data: pairedMessage }),
        );
        expect(MockSocket.instances[0]?.url).toBe(bridgeUrl);
        expect(
            parsePairRequest(MockSocket.instances[0]?.send.mock.calls[0]?.[0])
                ?.status.worldId,
        ).toBe('world');
        const disconnectButton = dialogOptions.buttons.find(
            (item) => item.action === 'disconnect',
        );
        disconnectButton?.callback(new Event('click'), button);
        expect(MockSocket.instances[0]?.close).toHaveBeenCalledWith(
            1000,
            'Disconnected by GM',
        );
        expect(notifications.info).toHaveBeenCalledWith(
            'Disconnected from the local bridge.',
        );
        expect(notifications.error).not.toHaveBeenCalled();
    });
});
