import {
    type default as DialogV2,
    type DialogV2Configuration,
} from '@client/applications/api/dialog.mjs';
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
    class ShipDialog extends foundry.applications.api.DialogV2 {
        protected override async _onFirstRender(): Promise<void> {
            await super._onFirstRender();
            const name = this.element.querySelector<HTMLInputElement>(
                'input[name="unlinkedName"]',
            );
            if (name) {
                const actor = this.element.querySelector<HTMLSelectElement>(
                    'select[name="actorId"]',
                );
                if (actor) {
                    let manualName = name.value;
                    actor.addEventListener('change', () => {
                        if (!name.readOnly) manualName = name.value;
                        name.readOnly = !!actor.value;
                        name.required = !name.readOnly;
                        name.value = name.readOnly
                            ? (actor.selectedOptions[0]?.textContent ?? '')
                            : manualName;
                    });
                }
            }
            const quality = this.element.querySelector<HTMLInputElement>(
                'input[name="loyalty"], input[name="skill"]',
            );
            if (!quality) return;
            const min = Number(quality.min);
            const max = Number(quality.max);
            quality.addEventListener('input', () => {
                const entered = quality.valueAsNumber;
                if (entered < min) quality.value = quality.min;
                else if (entered > max) quality.value = quality.max;
            });
        }

        protected override async _onSubmit(
            button: HTMLButtonElement,
            event: PointerEvent | SubmitEvent,
        ): Promise<DialogV2> {
            // DialogV2 closes even when a button callback returns null.
            if (
                button.dataset.action === 'save' &&
                !button.form?.reportValidity()
            )
                return this;
            return super._onSubmit(button, event);
        }
    }

    return new Promise((resolve, reject) => {
        let response: unknown = null;
        const dialog = new ShipDialog({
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
