import { afterEach, expect, it, vi } from 'vitest';
import { waitForShipDialog } from '../../../src/features/ship-manifest/ship-dialog.ts';
import { type ShipApplication } from '../../../src/features/ship-manifest/ship.types.js';

afterEach(() => vi.unstubAllGlobals());

it('clamps crew quality on input and keeps the form open for an invalid submission', async () => {
    const quality = Object.assign(new EventTarget(), {
        min: '-10',
        max: '10',
        value: '0',
        valueAsNumber: 0,
    });
    class NativeDialog extends EventTarget {
        element = {
            querySelector: (selector: string) =>
                selector.includes('loyalty') ? quality : null,
        };

        constructor(
            private readonly options: {
                submit: (result: string) => Promise<void>;
            },
        ) {
            super();
        }

        async _onFirstRender() {}

        async _onSubmit(button: HTMLButtonElement, event: SubmitEvent) {
            event.preventDefault();
            await this.options.submit(button.dataset.action ?? '');
            this.dispatchEvent(new Event('close'));
            return this;
        }
    }

    vi.stubGlobal('foundry', {
        applications: { api: { DialogV2: NativeDialog } },
    });
    const renderChild = vi.fn((dialog: NativeDialog) =>
        dialog._onFirstRender(),
    );
    const host = { renderChild } as unknown as ShipApplication;
    const result = waitForShipDialog(host, {
        window: { title: 'Ship details' },
    });
    const [dialog] = renderChild.mock.calls[0]!;
    await renderChild.mock.results[0]?.value;
    for (const [entered, expected] of [
        ['14', '10'],
        ['-14', '-10'],
        ['4', '4'],
        ['', ''],
    ] as const) {
        quality.value = entered;
        quality.valueAsNumber = entered ? Number(entered) : NaN;
        quality.dispatchEvent(new Event('input'));
        expect(quality.value).toBe(expected);
    }

    const onClose = vi.fn();
    dialog.addEventListener('close', onClose);
    const form = {
        reportValidity: vi
            .fn()
            .mockReturnValueOnce(false)
            .mockReturnValueOnce(true),
    };
    const button = {
        dataset: { action: 'save' },
        form,
    } as unknown as HTMLButtonElement;
    const event = new Event('submit') as SubmitEvent;

    await dialog._onSubmit(button, event);
    expect(onClose).not.toHaveBeenCalled();

    await dialog._onSubmit(button, event);
    await expect(result).resolves.toBe('save');
    expect(onClose).toHaveBeenCalledOnce();
});

it('fills and locks the new officer name when an Actor is selected', async () => {
    const name = Object.assign(new EventTarget(), {
        value: '',
        readOnly: false,
        required: true,
    });
    const actor = Object.assign(new EventTarget(), {
        value: '',
        selectedOptions: [{ textContent: 'No linked Actor' }],
    });
    class NativeDialog extends EventTarget {
        element = {
            querySelector: (selector: string) =>
                selector.includes('unlinkedName')
                    ? name
                    : selector.includes('actorId')
                      ? actor
                      : null,
        };

        async _onFirstRender() {}
    }
    vi.stubGlobal('foundry', {
        applications: { api: { DialogV2: NativeDialog } },
    });
    const renderChild = vi.fn((dialog: NativeDialog) =>
        dialog._onFirstRender(),
    );
    const host = { renderChild } as unknown as ShipApplication;
    const result = waitForShipDialog(host, {
        window: { title: 'Officer or specialist' },
    });
    const [dialog] = renderChild.mock.calls[0]!;
    await renderChild.mock.results[0]?.value;

    name.value = 'Manual name';
    actor.value = 'raj-id';
    actor.selectedOptions = [{ textContent: 'Raj' }];
    actor.dispatchEvent(new Event('change'));
    expect(name).toMatchObject({
        value: 'Raj',
        readOnly: true,
        required: false,
    });

    actor.value = 'another-id';
    actor.selectedOptions = [{ textContent: 'Another Actor' }];
    actor.dispatchEvent(new Event('change'));
    expect(name.value).toBe('Another Actor');

    actor.value = '';
    actor.dispatchEvent(new Event('change'));
    expect(name).toMatchObject({
        value: 'Manual name',
        readOnly: false,
        required: true,
    });

    dialog.dispatchEvent(new Event('close'));
    await expect(result).resolves.toBeNull();
});
