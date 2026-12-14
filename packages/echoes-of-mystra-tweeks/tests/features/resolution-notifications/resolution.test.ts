import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerResolutionNotifications } from '../../../src/features/resolution-notifications/resolution.ts';

function install() {
    const enqueue = vi.fn<(...args: unknown[]) => unknown>(() => ({
        id: 42,
        active: true,
    }));
    class NativeNotifications {
        notify(...args: unknown[]) {
            return enqueue(...args);
        }
        error(message: string | object, options?: object) {
            return this.notify(message, 'error', options);
        }
    }
    const config = { ui: { notifications: NativeNotifications } };
    vi.stubGlobal('CONFIG', config);
    registerResolutionNotifications();
    return { notifications: new config.ui.notifications(), enqueue };
}

describe('native resolution notifications', () => {
    afterEach(() => vi.unstubAllGlobals());

    it.each(['Screen', 'Scale', 'Window'])(
        'never queues or logs %s errors on startup or repeated resizes',
        (kind) => {
            const { notifications, enqueue } = install();
            const options = { permanent: true, format: { curWidth: 800 } };
            for (let index = 0; index < 3; index++) {
                const handle = notifications.error(
                    `ERROR.RESOLUTION.${kind}`,
                    options,
                );
                expect(handle).toMatchObject({
                    id: Number.POSITIVE_INFINITY,
                    active: false,
                    console: false,
                });
            }
            expect(enqueue).not.toHaveBeenCalled();
        },
    );

    it('preserves other errors, objects, options and native notification handles', () => {
        const { notifications, enqueue } = install();
        const options = { permanent: true, console: true };
        for (const message of [
            'ERROR.BrowserVersion',
            'ERROR.WebGL',
            'ERROR.RESOLUTION.Unrelated',
            new Error('Texture resolution unsupported'),
        ]) {
            expect(notifications.error(message, options)).toEqual({
                id: 42,
                active: true,
            });
            expect(enqueue).toHaveBeenLastCalledWith(message, 'error', options);
        }
        notifications.notify('Saved', 'success', options);
        expect(enqueue).toHaveBeenLastCalledWith('Saved', 'success', options);
    });
});
