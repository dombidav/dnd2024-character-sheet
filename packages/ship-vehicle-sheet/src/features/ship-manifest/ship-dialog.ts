import { type DialogV2Configuration } from '@client/applications/api/dialog.mjs';
import { type ShipApplication } from './ship.types.js';

export async function renderShipChild(
    host: ShipApplication,
    child: ShipApplication,
): Promise<void> {
    // The v14 API renders children in the sheet's window. The installed types omit it.
    if ('renderChild' in host && typeof host.renderChild === 'function')
        await host.renderChild(child);
    else await child.render({ force: true });
}

export function waitForShipDialog(
    host: ShipApplication,
    options: DeepPartial<DialogV2Configuration>,
): Promise<unknown> {
    return new Promise((resolve, reject) => {
        let response: unknown = null;
        const dialog = new foundry.applications.api.DialogV2({
            ...options,
            submit: async (result: unknown) => {
                response = result;
            },
        });
        dialog.addEventListener('close', () => resolve(response), {
            once: true,
        });
        void renderShipChild(host, dialog).catch(reject);
    });
}
