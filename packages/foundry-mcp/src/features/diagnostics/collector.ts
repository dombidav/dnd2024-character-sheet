import {
    cleanDiagnostic,
    diagnosticsStart,
    type DiagnosticEvent,
} from '@template/module-common';
import { MODULE_ID } from '../../module-id.ts';
import { type LibWrapperApi } from './lib-wrapper.types.js';

/** Observe only the paired GM client. Never serialize arbitrary console arguments. */
export function collectDiagnostics(socket: WebSocket): () => void {
    let isActive = true;
    let isNotifying = false;
    let windowStart = 0;
    let sent = 0;
    let dropped = 0;
    let seen = new WeakSet<Error>();
    let hasResetPending = false;

    function record(
        severity: DiagnosticEvent['severity'],
        source: DiagnosticEvent['source'],
        value: unknown,
        fallback = '',
    ): void {
        if (
            !isActive ||
            socket.readyState !== WebSocket.OPEN ||
            !game.user.isGM
        )
            return;
        try {
            const error = value instanceof Error ? value : undefined;
            if (error && seen.has(error)) return;
            const now = performance.now();
            if (now - windowStart >= 1000) {
                windowStart = now;
                sent = 0;
            }
            if (sent >= 20 || socket.bufferedAmount > 64 * 1024) {
                dropped = Math.min(dropped + 1, 1_000_000);
                return;
            }
            const message =
                error?.message ??
                (typeof value === 'string' ? value : fallback);
            if (!message) return;
            const event: DiagnosticEvent = {
                type: 'diagnostic',
                severity,
                source,
                message: cleanDiagnostic(message, 512),
                stack: cleanDiagnostic(error?.stack ?? '', 768),
                dropped,
            };
            if (!event.message) return;
            socket.send(JSON.stringify(event));
            sent++;
            dropped = 0;
            if (error) {
                seen.add(error);
                // The same exception may reach both the hook and the console
                // synchronously. A later throw of that object is a new occurrence.
                if (!hasResetPending) {
                    hasResetPending = true;
                    queueMicrotask(() => {
                        seen = new WeakSet<Error>();
                        hasResetPending = false;
                    });
                }
            }
        } catch {
            // A broken diagnostic value or closed socket must never interrupt the original log.
            dropped = Math.min(dropped + 1, 1_000_000);
        }
    }

    const onError = (event: ErrorEvent) =>
        record('error', 'window', event.error, event.message);
    const onRejection = (event: PromiseRejectionEvent) =>
        record('error', 'promise', event.reason);
    // Installing observers can itself trigger a libWrapper warning. The server
    // must receive the start frame before any observer can publish a diagnostic.
    socket.send(diagnosticsStart);
    const hook = Hooks.on('error', (location, error) => {
        record(
            'error',
            'foundry',
            error,
            typeof location === 'string' ? location : '',
        );
    });
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);

    // Foundry v14 has no notification hook, and direct console messages have no
    // DOM event. Keep these wrappers scoped to pairing and forward native calls.
    const notifications = ui.notifications;
    const originalNotify = notifications.notify;
    const hasOwnNotify = Object.hasOwn(notifications, 'notify');
    const wrapper = (
        globalThis as typeof globalThis & { libWrapper?: LibWrapperApi }
    ).libWrapper;
    const target = 'CONFIG.ui.notifications.prototype.notify';
    let unregister: (() => void) | undefined;
    function observeNotification(
        wrapped: typeof originalNotify,
        ...args: Parameters<typeof originalNotify>
    ) {
        const isNested = isNotifying;
        isNotifying = true;
        try {
            const result = wrapped(...args);
            const type = args[1];
            if (
                (type === 'warning' || type === 'error') &&
                Number.isFinite(result.id)
            )
                record(type, 'notification', result.error ?? result.message);
            return result;
        } finally {
            isNotifying = isNested;
        }
    }
    const nativeNotify = originalNotify.bind(notifications);
    const notify: typeof originalNotify = (...args) =>
        observeNotification(nativeNotify, ...args);
    const originalWarn = console.warn;
    const originalError = console.error;
    function observeConsole(
        severity: DiagnosticEvent['severity'],
        args: unknown[],
    ): void {
        if (!isActive || isNotifying) return;
        const error = args.find((value) => value instanceof Error);
        record(
            severity,
            'console',
            error ?? args.find((value) => typeof value === 'string'),
        );
    }
    const warn: typeof console.warn = (...args: unknown[]) => {
        originalWarn.apply(console, args);
        observeConsole('warning', args);
    };
    const error: typeof console.error = (...args: unknown[]) => {
        originalError.apply(console, args);
        observeConsole('error', args);
    };
    function stop(): void {
        if (!isActive) return;
        isActive = false;
        if (console.warn === warn) console.warn = originalWarn;
        if (console.error === error) console.error = originalError;
        if (unregister) {
            try {
                unregister();
            } catch {
                // Other modules can unregister their targets during shutdown.
            }
        } else if (!wrapper && notifications.notify === notify) {
            if (hasOwnNotify) notifications.notify = originalNotify;
            else Reflect.deleteProperty(notifications, 'notify');
        }
        window.removeEventListener('error', onError);
        window.removeEventListener('unhandledrejection', onRejection);
        Hooks.off('error', hook);
        if (dropped && socket.readyState === WebSocket.OPEN) {
            try {
                socket.send(
                    JSON.stringify({ type: 'diagnostic-gap', dropped }),
                );
            } catch {
                // The page can close while the socket is draining.
            }
        }
    }
    try {
        if (wrapper) {
            wrapper.register(MODULE_ID, target, observeNotification, 'WRAPPER');
            unregister = () => wrapper.unregister(MODULE_ID, target);
        } else notifications.notify = notify;
        console.warn = warn;
        console.error = error;
    } catch (error) {
        stop();
        throw error;
    }
    return stop;
}
