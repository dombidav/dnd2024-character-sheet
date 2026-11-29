import {
    ABILITIES,
    FIELD_PATHS,
    VIEWS,
    getAbilityScore,
    getFieldValue,
    hasKey,
    parseFieldValue,
    parseHitPoints,
} from './paper-sheet-data.ts';
import {
    type PaperActor,
    type PaperDraft,
    type PaperField,
    type PaperInputPermissions,
    type PaperPartState,
    type PaperSearchQueries,
    type PaperView,
} from './paper-sheet.types.js';

const fields = 'input[data-paper-field]';

function isInput(target: EventTarget | null): target is HTMLInputElement {
    // A popped-out application's elements can have been created in another window.
    return (
        target !== null && 'nodeName' in target && target.nodeName === 'INPUT'
    );
}

export function createPaperInputs(
    actor: PaperActor,
    searchQueries: PaperSearchQueries,
    permissions: PaperInputPermissions,
) {
    const scroll = new Map<PaperView, number>();
    const sections = new Map<string, boolean>();
    const pendingFields = new Set<PaperField>();
    const replacedHpInputs = new WeakSet<HTMLInputElement>();

    function attach(partId: string, html: HTMLElement) {
        if (partId === 'body') {
            const view = html.dataset.paperView;
            if (
                view === 'character' &&
                permissions.isEditing() &&
                permissions.canEdit()
            ) {
                html.addEventListener('change', (event) => {
                    if (isInput(event.target)) void commitAbility(event.target);
                });
                html.addEventListener('keydown', (event) => {
                    if (
                        event.key !== 'Enter' ||
                        !isInput(event.target) ||
                        !event.target.dataset.paperAbility
                    )
                        return;
                    event.preventDefault();
                    event.target.blur();
                });
            }
            for (const search of html.querySelectorAll<HTMLInputElement>(
                'input[data-paper-search]',
            )) {
                const key = search.dataset.paperSearch;
                const panel = search.closest('[data-section]');
                if (!panel || !hasKey(searchQueries, key)) continue;
                const rows = Array.from(
                    panel.querySelectorAll<HTMLElement>('[data-paper-item]'),
                    (element) => ({
                        element,
                        name: (
                            element.dataset.paperItem ?? ''
                        ).toLocaleLowerCase(),
                    }),
                );
                const empty = panel.querySelector<HTMLElement>(
                    '[data-paper-no-matches]',
                );
                const filter = () => {
                    searchQueries[key] = search.value;
                    const query = search.value.trim().toLocaleLowerCase();
                    let hasMatch = false;
                    for (const { element, name } of rows) {
                        const isMatch = name.includes(query);
                        if (element.hidden === isMatch)
                            element.hidden = !isMatch;
                        hasMatch ||= isMatch;
                    }
                    if (empty) empty.hidden = hasMatch;
                };
                search.addEventListener('input', filter);
                if (search.value) filter();
            }
            return;
        }
        if (partId !== 'summary') return;
        // The part owns these listeners. Replacing it releases them with its DOM.
        html.addEventListener('change', (event) => {
            const input = event.target;
            if (isInput(input) && input.dataset.paperField !== 'hp')
                void commitField(input);
        });
        html.addEventListener(
            'blur',
            (event) => {
                const input = event.target;
                if (
                    isInput(input) &&
                    input.dataset.paperField === 'hp' &&
                    !replacedHpInputs.has(input)
                ) {
                    void commitField(input);
                }
            },
            true,
        );
        html.addEventListener('keydown', (event) => {
            const input = event.target;
            if (
                event.key !== 'Enter' ||
                !isInput(input) ||
                !input.matches(fields)
            )
                return;
            event.preventDefault();
            if (input.dataset.paperField !== 'hp') void commitField(input);
            input.blur();
        });
    }

    function beforeSync(
        partId: string,
        prior: HTMLElement,
        state: PaperPartState,
    ) {
        if (partId === 'summary') {
            const focused = prior.ownerDocument.activeElement;
            for (const input of prior.querySelectorAll<HTMLInputElement>(
                fields,
            )) {
                const isFocused = focused === input;
                if (isFocused && input.dataset.paperField === 'hp')
                    replacedHpInputs.add(input);
                if (!isFocused && input.value === input.defaultValue) continue;
                state.drafts ??= new Map<string, PaperDraft>();
                state.drafts.set(input.dataset.paperField ?? '', {
                    value: input.value,
                    base: input.defaultValue,
                    isFocused,
                    selectionStart: input.selectionStart,
                    selectionEnd: input.selectionEnd,
                });
            }
        } else if (partId === 'body') {
            rememberBody(prior);
        }
    }

    function afterSync(
        partId: string,
        next: HTMLElement,
        state: PaperPartState,
    ) {
        if (partId === 'summary' && state.drafts) {
            for (const input of next.querySelectorAll<HTMLInputElement>(
                fields,
            )) {
                const draft = state.drafts.get(input.dataset.paperField ?? '');
                if (!draft) continue;
                if (draft.value !== draft.base) {
                    input.defaultValue = draft.base;
                    input.value = draft.value;
                }
                if (
                    draft.isFocused &&
                    next.ownerDocument.activeElement !== input
                ) {
                    input.focus({ preventScroll: true });
                    if (
                        draft.selectionStart !== null &&
                        draft.selectionEnd !== null
                    ) {
                        input.setSelectionRange(
                            draft.selectionStart,
                            draft.selectionEnd,
                        );
                    }
                }
            }
        } else if (partId === 'body') {
            restoreBody(next);
        }
    }

    function rememberBody(body: HTMLElement): void {
        const view = body.dataset.paperView;
        if (!hasKey(VIEWS, view)) return;
        scroll.set(view, body.scrollTop);
        for (const section of body.querySelectorAll<HTMLDetailsElement>(
            'details[data-section]',
        )) {
            sections.set(`${view}:${section.dataset.section}`, section.open);
        }
    }

    function restoreBody(body: HTMLElement): void {
        const view = body.dataset.paperView;
        if (!hasKey(VIEWS, view)) return;
        for (const section of body.querySelectorAll<HTMLDetailsElement>(
            'details[data-section]',
        )) {
            section.open =
                sections.get(`${view}:${section.dataset.section}`) ??
                section.open;
        }
        body.scrollTop = scroll.get(view) ?? 0;
    }

    async function commitField(input: HTMLInputElement): Promise<void> {
        const key = input.dataset.paperField;
        if (
            !hasKey(FIELD_PATHS, key) ||
            !permissions.canEdit() ||
            !permissions.canReadStats() ||
            (key === 'name' && !permissions.isEditing()) ||
            pendingFields.has(key)
        )
            return;
        const base = input.defaultValue;
        const submitted = input.value;
        if (base === submitted) {
            if (key === 'hp')
                input.value = input.defaultValue = getFieldValue(actor, key);
            return;
        }
        const hp = actor.system.attributes.hp;
        const value =
            key === 'hp'
                ? parseHitPoints(submitted, hp.value, hp.effectiveMax)
                : parseFieldValue(key, submitted);
        const current = getFieldValue(actor, key);
        if (value === undefined || (key !== 'hp' && current !== base)) {
            input.defaultValue = current;
            input.value = current;
            ui.notifications.warn(
                value === undefined
                    ? 'Enter a valid value.'
                    : 'This field changed on another client. Check the current value and try again.',
            );
            return;
        }
        if (String(value) === current) {
            input.value = input.defaultValue = current;
            return;
        }
        pendingFields.add(key);
        input.defaultValue = submitted;
        try {
            await actor.update({ [FIELD_PATHS[key]]: value });
            if (input.isConnected && input.value === submitted) {
                input.value = input.defaultValue = getFieldValue(actor, key);
            }
        } catch (error) {
            if (input.isConnected) input.defaultValue = base;
            ui.notifications.error(
                error instanceof Error
                    ? error.message
                    : 'Could not update the character.',
            );
        } finally {
            pendingFields.delete(key);
        }
    }

    async function commitAbility(input: HTMLInputElement): Promise<void> {
        const key = input.dataset.paperAbility;
        if (
            !permissions.isEditing() ||
            !permissions.canEdit() ||
            !hasKey(ABILITIES, key)
        )
            return;
        const current = getAbilityScore(actor, key);
        if (String(current) !== input.defaultValue) {
            input.value = input.defaultValue = String(current);
            ui.notifications.warn(
                'The ability score changed. Check the current value and try again.',
            );
            return;
        }
        const value = input.valueAsNumber;
        if (!Number.isSafeInteger(value) || value < 0) {
            input.value = String(current);
            ui.notifications.warn('Enter a valid ability score.');
        } else if (value !== current) {
            try {
                await actor.update({
                    [`system.abilities.${key}.value`]: value,
                });
            } catch (error) {
                input.value = String(current);
                ui.notifications.error(
                    error instanceof Error
                        ? error.message
                        : 'Could not update the ability score.',
                );
            }
        }
    }

    function stepHitPoints(element: HTMLElement, target: HTMLElement): void {
        const step = target.dataset.step;
        if (
            (step !== '+1' && step !== '-1') ||
            !permissions.canEdit() ||
            pendingFields.has('hp')
        )
            return;
        const input = element.querySelector<HTMLInputElement>(
            'input[data-paper-field="hp"]',
        );
        if (!input) return;
        if (input.ownerDocument.activeElement === input) {
            input.blur();
            if (pendingFields.has('hp')) return;
        }
        input.focus({ preventScroll: true });
        input.value = step;
        input.blur();
        target.focus({ preventScroll: true });
    }

    return {
        attach,
        beforeSync,
        afterSync,
        rememberBody,
        restoreBody,
        stepHitPoints,
    };
}
