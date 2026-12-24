import { type default as Notifications } from '@client/applications/ui/notifications.mjs';

export interface LibWrapperApi {
    register(
        moduleId: string,
        target: string,
        wrapper: (
            wrapped: Notifications['notify'],
            ...args: Parameters<Notifications['notify']>
        ) => ReturnType<Notifications['notify']>,
        mode: 'WRAPPER',
    ): number;
    unregister(moduleId: string, target: string): void;
}
