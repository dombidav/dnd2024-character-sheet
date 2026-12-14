import {
    type Notification,
    type NotificationOptions,
} from '@client/applications/ui/notifications.mjs';

/** Suppress native screen, viewport and scaling errors before localization or queuing. */
export function registerResolutionNotifications(): void {
    const BaseNotifications = CONFIG.ui.notifications;
    class QuietResolutionNotifications extends BaseNotifications {
        override notify(
            message: string | object,
            type: 'info' | 'warning' | 'error' | 'success' = 'info',
            options?: NotificationOptions,
        ): Notification {
            if (
                message !== 'ERROR.RESOLUTION.Screen' &&
                message !== 'ERROR.RESOLUTION.Scale' &&
                message !== 'ERROR.RESOLUTION.Window'
            )
                return super.notify(message, type, options);

            // v14's private resolution validator also runs after every resize. Filter its
            // untranslated keys here, without DOM work, timers or replacing its other checks.
            // Native remove/has require id > 0. Infinity passes that check without colliding
            // with native finite, incrementing IDs; the handle never enters the native queue.
            return {
                id: Number.POSITIVE_INFINITY,
                type,
                message,
                timestamp: 0,
                permanent: false,
                console: false,
                active: false,
                progress: false,
                pct: 0,
                remove: () => undefined,
                update: () => undefined,
            };
        }
    }
    CONFIG.ui.notifications = QuietResolutionNotifications;
}
