import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    bridgeUrl,
    pairedMessage,
    parsePairRequest,
    secureBridgeUrl,
    sqyreOrigin,
    diagnosticsStart,
    grantRejected,
    grantLifetime,
} from '@template/module-common';
import { onReady } from '../../../src/lifecycle.ts';

class MockSocket {
    static OPEN = 1;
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
    removeEventListener(
        type: string,
        listener: EventListenerOrEventListenerObject,
    ): void {
        const current = this.listeners.get(type) ?? [];
        this.listeners.set(
            type,
            current.filter((item) => item !== listener),
        );
    }
    emit(type: string, event: Event = new Event(type)): void {
        for (const listener of this.listeners.get(type) ?? []) listener(event);
    }
}

function prepare(isGM = true, origin = 'http://localhost:30000') {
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
    const notifications = {
        info: vi.fn(),
        error: vi.fn(),
        warn: vi.fn(),
        notify: vi.fn(),
    };
    vi.stubGlobal('Hooks', { on: vi.fn(() => 1), off: vi.fn() });
    vi.stubGlobal('foundry', {
        applications: { api: { DialogV2: MockDialog } },
    });
    vi.stubGlobal('game', {
        user: { isGM, id: 'gm' },
        settings,
        world: { id: 'world' },
        system: { id: 'dnd5e' },
        documentTypes: { Actor: ['character', 'ship-vehicle-sheet.ship'] },
        version: '14.370',
        modules: { get: () => ({ version: '0.0.0' }) },
    });
    vi.stubGlobal('ui', { notifications });
    vi.stubGlobal('location', { origin });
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
    vi.useRealTimers();
    MockSocket.instances = [];
    vi.unstubAllGlobals();
});

describe('Foundry MCP pairing controls', () => {
    it('only resumes a remembered grant after ready and ends retries on page exit', () => {
        vi.useFakeTimers();
        const token = 'b'.repeat(64);
        const grant = JSON.stringify({
            token,
            expiresAt: Date.now() + grantLifetime,
        });
        const storage = { getItem: vi.fn(() => grant), removeItem: vi.fn() };
        vi.stubGlobal('localStorage', storage);
        prepare();
        expect(storage.getItem).toHaveBeenCalledWith(
            'foundry-mcp:grant:world:gm',
        );
        const socket = MockSocket.instances[0]!;
        socket.emit('open');
        expect(parsePairRequest(socket.send.mock.calls[0]![0])).toMatchObject({
            type: 'resume',
            token,
            userId: 'gm',
        });
        socket.emit('error');
        vi.advanceTimersByTime(1000);
        expect(MockSocket.instances).toHaveLength(2);
        MockSocket.instances[1]!.emit('error');
        window.dispatchEvent(new Event('pagehide'));
        vi.runAllTimers();
        expect(MockSocket.instances).toHaveLength(2);
    });

    it('forgets a rejected grant without repeatedly reconnecting', () => {
        vi.useFakeTimers();
        const storage = {
            getItem: vi.fn(() =>
                JSON.stringify({
                    token: 'b'.repeat(64),
                    expiresAt: Date.now() + 1000,
                }),
            ),
            removeItem: vi.fn(),
        };
        vi.stubGlobal('localStorage', storage);
        prepare();
        MockSocket.instances[0]!.emit('open');
        MockSocket.instances[0]!.emit(
            'message',
            Object.assign(new Event('message'), { data: grantRejected }),
        );
        expect(storage.removeItem).toHaveBeenCalledOnce();
        vi.runAllTimers();
        expect(MockSocket.instances).toHaveLength(1);
    });
    it('does no work before the world is ready except register one hook', async () => {
        const once = vi.fn();
        vi.stubGlobal('Hooks', { once });
        await import('../../../src/main.ts');
        expect(once).toHaveBeenCalledExactlyOnceWith('ready', onReady);
    });

    it('keeps the menu unavailable to players and remote worlds', () => {
        expect(prepare(false).settings.registerMenu).not.toHaveBeenCalled();
        expect(
            prepare(true, 'https://example.org').settings.registerMenu,
        ).not.toHaveBeenCalled();
        expect(
            prepare(false, sqyreOrigin).settings.registerMenu,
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

    it.each([
        ['http://localhost:30000', bridgeUrl],
        [sqyreOrigin, secureBridgeUrl],
        [sqyreOrigin, secureBridgeUrl, true],
    ])(
        'pairs only after the explicit button on %s and clears the code field',
        (origin, expectedUrl, shouldRemember = false) => {
            const storage = {
                getItem: vi.fn(),
                setItem: vi.fn(),
                removeItem: vi.fn(),
            };
            vi.stubGlobal('localStorage', storage);
            const { getMenuOptions, getDialogOptions, notifications } = prepare(
                true,
                origin,
            );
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
                form: {
                    querySelector: (selector: string) =>
                        selector.includes('remember')
                            ? { checked: shouldRemember }
                            : input,
                },
            } as unknown as HTMLButtonElement;
            pairButton?.callback(new Event('click'), button);
            expect(input.value).toBe('');
            expect(MockSocket.instances).toHaveLength(1);
            expect(MockSocket.instances[0]).toBeDefined();
            MockSocket.instances[0]?.emit('open');
            expect(
                parsePairRequest(
                    MockSocket.instances[0]!.send.mock.calls[0]![0],
                ),
            ).toEqual({
                type: 'pair',
                version: 1,
                code: '0123456789abcdef0123456789abcdef',
                ...(shouldRemember ? { rememberFor: 'gm' } : {}),
                status: {
                    worldId: 'world',
                    systemId: 'dnd5e',
                    foundryVersion: '14.370',
                    moduleVersion: '0.0.0',
                },
            });
            const grant = JSON.stringify({
                token: 'b'.repeat(64),
                expiresAt: Date.now() + grantLifetime,
            });
            MockSocket.instances[0]!.readyState = MockSocket.OPEN;
            MockSocket.instances[0]?.emit(
                'message',
                Object.assign(new Event('message'), {
                    data: shouldRemember ? grant : pairedMessage,
                }),
            );
            if (shouldRemember) {
                expect(storage.setItem).toHaveBeenCalledWith(
                    'foundry-mcp:grant:world:gm',
                    grant,
                );
                storage.getItem.mockReturnValue(grant);
            } else expect(storage.setItem).not.toHaveBeenCalled();
            expect(MockSocket.instances[0]?.send).toHaveBeenCalledWith(
                diagnosticsStart,
            );
            expect(MockSocket.instances[0]?.send).toHaveBeenCalledWith(
                JSON.stringify({
                    type: 'actor-types',
                    types: ['character', 'ship-vehicle-sheet.ship'],
                }),
            );
            expect(MockSocket.instances[0]?.url).toBe(expectedUrl);
            expect(
                parsePairRequest(
                    MockSocket.instances[0]?.send.mock.calls[0]?.[0],
                )?.status.worldId,
            ).toBe('world');
            const disconnectButton = dialogOptions.buttons.find(
                (item) => item.action === 'disconnect',
            );
            disconnectButton?.callback(new Event('click'), button);
            if (shouldRemember)
                expect(storage.removeItem).toHaveBeenCalledWith(
                    'foundry-mcp:grant:world:gm',
                );
            expect(MockSocket.instances[0]?.send).toHaveBeenLastCalledWith(
                '{"type":"disconnect","version":1}',
            );
            expect(MockSocket.instances[0]?.close).toHaveBeenCalledWith(
                1000,
                'Disconnected by GM',
            );
            expect(notifications.info).toHaveBeenCalledWith(
                'Disconnected from the local bridge.',
            );
            expect(notifications.error).not.toHaveBeenCalled();
        },
    );
});
