import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { diagnosticsStart, parseDiagnostic } from '@template/module-common';
import { collectDiagnostics } from '../../../src/features/diagnostics/collector.ts';

describe('paired diagnostic collection', () => {
    const send = vi.fn();
    const notify = vi.fn((message: string) => ({ id: 1, message }));
    const off = vi.fn();
    let stop: (() => void) | undefined;
    let onError: (location: string, error: Error) => void;
    let originalWarn: typeof console.warn;
    let originalError: typeof console.error;

    beforeEach(() => {
        vi.stubGlobal('game', { user: { isGM: true } });
        vi.stubGlobal('window', new EventTarget());
        vi.stubGlobal('WebSocket', { OPEN: 1 });
        vi.stubGlobal('ui', { notifications: { notify } });
        vi.stubGlobal('Hooks', {
            on: vi.fn((_name, callback) => {
                onError = callback;
                return 42;
            }),
            off,
        });
        originalWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        originalError = vi.spyOn(console, 'error').mockImplementation(() => {});
        stop = collectDiagnostics({
            readyState: 1,
            bufferedAmount: 0,
            send,
        } as unknown as WebSocket);
    });

    afterEach(() => {
        stop?.();
        vi.unstubAllGlobals();
    });

    it('forwards native calls, strips credentials and ignores arbitrary objects', async () => {
        const error = new Error(
            'Failure at https://example.org/file?token=private',
        );
        onError('example', error);
        console.error(error);
        await Promise.resolve();
        console.error(error);
        console.warn('warning', { private: 'do not serialize' });
        ui.notifications.notify('password=private', 'warning');
        ui.notifications.notify('hidden', 'info');
        window.dispatchEvent(
            Object.assign(new Event('unhandledrejection'), {
                reason: 'Rejected',
            }),
        );
        window.dispatchEvent(
            Object.assign(new Event('error'), { message: 'Uncaught' }),
        );
        expect(send.mock.calls[0]?.[0]).toBe(diagnosticsStart);
        const events = send.mock.calls
            .slice(1)
            .map(([text]) => parseDiagnostic(text));
        expect(events.map((event) => event?.source)).toEqual([
            'foundry',
            'console',
            'console',
            'notification',
            'promise',
            'window',
        ]);
        expect(JSON.stringify(events)).not.toContain('private');
        expect(originalError).toHaveBeenCalledTimes(2);
        expect(originalWarn).toHaveBeenCalledOnce();
        expect(notify).toHaveBeenCalledTimes(2);
    });

    it('starts the run before a hook registration can report an error', () => {
        stop?.();
        send.mockClear();
        vi.stubGlobal('Hooks', {
            on: vi.fn((_name, callback) => {
                callback('setup', new Error('Wrapper conflict'));
                return 43;
            }),
            off,
        });
        stop = collectDiagnostics({
            readyState: 1,
            bufferedAmount: 0,
            send,
        } as unknown as WebSocket);
        expect(send.mock.calls[0]?.[0]).toBe(diagnosticsStart);
        expect(parseDiagnostic(send.mock.calls[1]?.[0])).toMatchObject({
            source: 'foundry',
            message: 'Wrapper conflict',
        });
    });

    it('reports the final burst loss, restores handlers and stops once', () => {
        for (let i = 0; i < 25; i++) console.warn('Warning');
        stop?.();
        stop?.();
        expect(send).toHaveBeenCalledTimes(22);
        expect(send).toHaveBeenLastCalledWith(
            '{"type":"diagnostic-gap","dropped":5}',
        );
        expect(console.warn).toBe(originalWarn);
        expect(console.error).toBe(originalError);
        expect(ui.notifications.notify).toBe(notify);
        expect(off).toHaveBeenCalledExactlyOnceWith('error', 42);
        window.dispatchEvent(
            Object.assign(new Event('error'), { message: 'After disconnect' }),
        );
        console.warn('After disconnect');
        expect(send).toHaveBeenCalledTimes(22);
    });

    it('uses the libWrapper chain and unregisters only its own observer', () => {
        stop?.();
        const register = vi.fn();
        const unregister = vi.fn();
        vi.stubGlobal('libWrapper', { register, unregister });
        stop = collectDiagnostics({
            readyState: 1,
            bufferedAmount: 0,
            send,
        } as unknown as WebSocket);
        expect(ui.notifications.notify).toBe(notify);
        const [moduleId, target, observe, mode] = register.mock.calls[0]!;
        expect([moduleId, target, mode]).toEqual([
            'foundry-mcp',
            'CONFIG.ui.notifications.prototype.notify',
            'WRAPPER',
        ]);
        const result = observe(notify, 'from libWrapper', 'warning');
        expect(result).toEqual({ id: 1, message: 'from libWrapper' });
        expect(notify).toHaveBeenCalledOnce();
        expect(parseDiagnostic(send.mock.calls.at(-1)?.[0])).toMatchObject({
            severity: 'warning',
            source: 'notification',
        });
        stop();
        expect(unregister).toHaveBeenCalledExactlyOnceWith(moduleId, target);
    });
});
