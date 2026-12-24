import { expect, it, vi } from 'vitest';
import { attachArmamentDrag } from '../../../src/features/combat/armament-drag.ts';

it('accepts a weapon drag from the same armament panel and moves it to the target group only once', () => {
    const panel = new EventTarget();
    const move = vi.fn();
    const receive = vi.fn();
    attachArmamentDrag(panel as HTMLElement, move, receive);
    const transfer = {
        setData: vi.fn(),
        effectAllowed: '',
        dropEffect: '',
    };
    const dispatch = (type: string, selector: string, dataset: object) => {
        const event = new Event(type, { cancelable: true });
        Object.defineProperties(event, {
            target: {
                value: {
                    closest: (query: string) =>
                        query === selector ? { dataset } : null,
                },
            },
            dataTransfer: { value: transfer },
        });
        panel.dispatchEvent(event);
        return event;
    };
    vi.stubGlobal('foundry', {
        applications: {
            ux: {
                TextEditor: {
                    implementation: {
                        getDragEventData: () => ({
                            type: 'Item',
                            uuid: 'Compendium.world.ship-weapon-compendium.Item.test',
                        }),
                    },
                },
            },
        },
    });
    for (const type of ['dragenter', 'dragover']) {
        expect(
            dispatch(type, '[data-weapon-group]', { weaponGroup: 'target' })
                .defaultPrevented,
        ).toBe(true);
        expect(transfer.dropEffect).toBe('copy');
    }
    dispatch('drop', '[data-weapon-group]', { weaponGroup: 'target' });
    expect(receive).toHaveBeenCalledExactlyOnceWith(
        'Compendium.world.ship-weapon-compendium.Item.test',
        'target',
    );
    expect(move).not.toHaveBeenCalled();
    dispatch('dragstart', '[data-weapon-id]', { weaponId: 'cannon' });
    expect(transfer.setData).toHaveBeenCalledWith(
        'application/x-ship-weapon',
        'cannon',
    );
    expect(transfer.effectAllowed).toBe('move');
    expect(
        dispatch('dragover', '[data-weapon-group]', { weaponGroup: 'target' })
            .defaultPrevented,
    ).toBe(true);
    expect(transfer.dropEffect).toBe('move');
    dispatch('drop', '[data-weapon-group]', { weaponGroup: 'target' });
    vi.unstubAllGlobals();
    expect(move).toHaveBeenCalledExactlyOnceWith('cannon', 'target');
});
