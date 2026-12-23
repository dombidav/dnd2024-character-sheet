import { expect, it, vi } from 'vitest';
import { attachArmamentDrag } from '../../../src/features/combat/armament-drag.ts';

it('accepts a weapon drag from the same armament panel and moves it to the target group only once', () => {
    const panel = new EventTarget();
    const move = vi.fn();
    attachArmamentDrag(panel as HTMLElement, move);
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
    dispatch('drop', '[data-weapon-group]', { weaponGroup: 'target' });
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
    dispatch('drop', '[data-weapon-group]', { weaponGroup: 'another' });
    expect(move).toHaveBeenCalledExactlyOnceWith('cannon', 'target');
});
