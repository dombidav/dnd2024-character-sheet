import { shipHpDraft } from './ship-state.ts';

export function attachShipHpInput(
    panel: HTMLElement,
    commit: (input: HTMLInputElement, id: string, value: string) => void,
): void {
    let active: HTMLInputElement | undefined;
    let previous = '';
    let draft = '';

    panel.addEventListener('focusin', (event) => {
        const input = event.target as HTMLInputElement;
        if (!input.dataset?.shipHp) return;
        active = input;
        previous = input.value;
        draft = input.value = '';
    });

    panel.addEventListener('beforeinput', (event) => {
        if (!active || event.target !== active) return;
        const inserted =
            event.data ?? event.dataTransfer?.getData('text/plain');
        if (inserted == null) return;
        const next =
            active.value.slice(0, active.selectionStart ?? 0) +
            inserted +
            active.value.slice(active.selectionEnd ?? 0);
        if (!shipHpDraft.test(next)) event.preventDefault();
    });

    panel.addEventListener('input', (event) => {
        if (!active || event.target !== active) return;
        // Some autofill and IME updates cannot be canceled in beforeinput.
        if (shipHpDraft.test(active.value)) draft = active.value;
        else active.value = draft;
    });

    panel.addEventListener('keydown', (event) => {
        if (!active || event.target !== active || event.isComposing) return;
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape') {
            const input = active;
            active = undefined;
            input.value = previous;
            input.blur();
        } else active.blur();
    });

    panel.addEventListener('focusout', (event) => {
        if (!active || event.target !== active) return;
        const input = active;
        active = undefined;
        const value = input.value;
        input.value = previous;
        const id = input.dataset.shipHp;
        if (id && value && value !== '+' && value !== '-')
            commit(input, id, value);
    });
}
