import { MODULE_ID } from '../../module-id.ts';
import { HooksUtils } from '@template/foundry-core';
import { type SceneV14 } from './vision.types.js';
import { isSharedView, state, verbose } from './settings.ts';
import { isPCToken, isSharedSource, refreshSources } from './vision.ts';

let panel: HTMLElement | undefined;
let panelEvents: AbortController | undefined;
let isPanelCollapsed = false;
let needsStatusRefresh = true;
let previewGeneration = 0;

export function registerControls(): void {
    Hooks.on('canvasReady', () => {
        mountPanel();
        refreshPanel();
    });
    HooksUtils.on('canvasTearDown', (currentCanvas, options) => {
        previewGeneration++;
        state.isPreviewActive =
            state.isPreviewActive &&
            options.nextScene?.id === currentCanvas.scene?.id;
        state.isPreviewLoading = false;
        if (canvas) canvas.stage.renderable = true;
        panelEvents?.abort();
        panel?.remove();
        panel = undefined;
    });
    Hooks.on('controlToken', refreshPreviewButton);
    Hooks.on('sightRefresh', () => {
        if (!needsStatusRefresh) return;
        needsStatusRefresh = false;
        refreshPanel();
    });
    for (const event of [
        'createToken',
        'deleteToken',
        'updateToken',
        'updateActor',
        'updateScene',
    ]) {
        Hooks.on(event, () => {
            needsStatusRefresh = true;
        });
    }
    Hooks.on('updateToken', (...args: unknown[]) => {
        const [document, changes] = args;
        if (
            !(document instanceof foundry.documents.TokenDocument) ||
            !changes ||
            typeof changes !== 'object'
        )
            return;
        if (
            document.parent?.id === canvas?.scene?.id &&
            ('flags' in changes ||
                Object.keys(changes).some((key) => key.startsWith('flags.')))
        )
            refreshSources();
    });
    Hooks.on(`${MODULE_ID}.sourcesChanged`, () => {
        needsStatusRefresh = true;
        refreshPanel();
    });
    Hooks.on(`${MODULE_ID}.enterPreview`, () => {
        void setPreview(true);
    });
    Hooks.on(`${MODULE_ID}.settingsChanged`, () => {
        if (!state.isPreviewEnabled) void setPreview(false);
        refreshSources();
        refreshPanel();
    });
    Hooks.on('renderSceneConfig', (...args: unknown[]) => {
        const [app, html] = args;
        if (
            app instanceof foundry.applications.sheets.SceneConfig &&
            html instanceof HTMLElement
        )
            addSceneControls(app, html);
    });
    Hooks.on('renderTokenConfig', (...args: unknown[]) => {
        const [app, html] = args;
        if (
            app instanceof foundry.applications.sheets.TokenConfig &&
            html instanceof HTMLElement
        )
            addTokenControls(app, html);
    });
}

function mountPanel(): void {
    panelEvents?.abort();
    panel?.remove();
    panelEvents = new AbortController();
    panel = document.createElement('section');
    panel.id = `${MODULE_ID}-vision`;
    panel.setAttribute('aria-label', 'Shared vision');
    panel.innerHTML = `<button type="button" class="eom-panel-toggle" data-action="toggle" aria-controls="${MODULE_ID}-vision-details"><i class="fa-solid fa-eye" aria-hidden="true"></i></button><div id="${MODULE_ID}-vision-details" data-details><p data-status role="status"></p><p data-sources></p>${game.user.isGM ? '<div class="eom-buttons"><button type="button" data-action="roster">Configure PCs</button><button type="button" data-action="preview">Vision preview</button></div><button type="button" data-action="scene" hidden>Enable scene vision</button>' : ''}</div>`;
    refreshPanelCollapse();
    document.body.append(panel);
    panel.addEventListener(
        'click',
        (event) => {
            const action = (
                event.target as HTMLElement
            ).closest<HTMLButtonElement>('button[data-action]')?.dataset.action;
            if (action === 'toggle') {
                isPanelCollapsed = !isPanelCollapsed;
                refreshPanelCollapse();
            }
            if (action === 'roster') void configurePCs();
            if (action === 'preview') void setPreview(!state.isPreviewActive);
            if (action === 'scene') void prepareScene();
        },
        { signal: panelEvents.signal },
    );
}

function refreshPanelCollapse(): void {
    if (!panel) return;
    panel.classList.toggle('is-collapsed', isPanelCollapsed);
    panel.querySelector<HTMLElement>('[data-details]')!.hidden =
        isPanelCollapsed;
    const button = panel.querySelector<HTMLButtonElement>(
        '[data-action="toggle"]',
    )!;
    const label = isPanelCollapsed
        ? 'Show shared vision details'
        : 'Hide shared vision details';
    button.setAttribute('aria-expanded', String(!isPanelCollapsed));
    button.setAttribute('aria-label', label);
    button.title = label;
}

function refreshPreviewButton(): void {
    const button = panel?.querySelector<HTMLButtonElement>(
        '[data-action="preview"]',
    );
    if (!button) return;
    button.hidden = !state.isPreviewEnabled;
    button.disabled =
        state.isPreviewLoading ||
        (!state.isPreviewActive &&
            !canvas?.tokens.controlled.some((token) =>
                isPCToken(token.document),
            ));
    button.textContent = state.isPreviewLoading
        ? 'Loading vision preview…'
        : state.isPreviewActive
          ? 'Exit vision preview'
          : 'Vision preview';
}

function refreshPanel(): void {
    if (!panel || !canvas?.ready) return;
    const sources = canvas.tokens.placeables.filter(
        (token) =>
            isSharedSource(token) &&
            (!isSharedView() ||
                (!!token.vision?.active && !token.vision.isBlinded)),
    );
    const hasSources = sources.length > 0;
    panel.hidden =
        !game.user.isGM && (!state.isSharedVisionEnabled || hasSources);
    panel.classList.toggle('is-preview', state.isPreviewActive);
    const status = panel.querySelector<HTMLElement>('[data-status]')!;
    status.textContent = state.isPreviewActive
        ? `GM vision preview · Full party${hasSources ? '' : ' · No shared vision available'}`
        : !canvas.visibility.tokenVision && state.isSharedVisionEnabled
          ? 'Token Vision is disabled in this scene'
          : hasSources
            ? 'Shared vision · Full party'
            : 'No shared vision available';
    const description = panel.querySelector<HTMLElement>('[data-sources]')!;
    description.hidden = !game.user.isGM;
    description.textContent =
        sources
            .map(
                (token) =>
                    `${token.name} (${canvas?.scene?.levels.get(token.document.level)?.name ?? 'level'})`,
            )
            .join(', ') ||
        'Configure PCs, then enable their native token sight.';
    const sceneButton = panel.querySelector<HTMLButtonElement>(
        '[data-action="scene"]',
    );
    if (sceneButton)
        sceneButton.hidden =
            canvas.visibility.tokenVision &&
            (canvas.scene as SceneV14 | null)?.fog.mode ===
                CONST.FOG_EXPLORATION_MODES.SHARED;
    refreshPreviewButton();
}

async function setPreview(shouldEnter: boolean): Promise<void> {
    if (
        !game.user.isGM ||
        !canvas?.ready ||
        state.isPreviewLoading ||
        shouldEnter === state.isPreviewActive
    )
        return;
    if (
        shouldEnter &&
        (!state.isPreviewEnabled ||
            !canvas.tokens.controlled.some((token) =>
                isPCToken(token.document),
            ))
    )
        return;
    const currentCanvas = canvas;
    if (
        shouldEnter &&
        (!currentCanvas.visibility.tokenVision ||
            (currentCanvas.scene as SceneV14 | null)?.fog.mode !==
                CONST.FOG_EXPLORATION_MODES.SHARED)
    ) {
        ui.notifications.warn(
            'Enable Token Vision and Shared fog before starting vision preview.',
        );
        return;
    }
    const generation = ++previewGeneration;
    state.isPreviewLoading = true;
    refreshPreviewButton();
    // Hide the canvas during the fog switch: no frame may expose a GM's private exploration.
    currentCanvas.stage.renderable = false;
    try {
        await currentCanvas.fog.save();
        if (generation !== previewGeneration) return;
        state.isPreviewActive = shouldEnter;
        if (shouldEnter) currentCanvas.tokens.activate();
        refreshSources();
        await currentCanvas.fog.load();
        if (generation !== previewGeneration) return;
        currentCanvas.perception.initialize();
        verbose.debug('Vision preview changed', () => ({
            isPreviewActive: shouldEnter,
        }));
    } catch (error) {
        state.isPreviewActive = false;
        refreshSources();
        ui.notifications.error(
            'Unable to load player exploration. Vision preview closed.',
        );
        console.error(`[${MODULE_ID}] Vision preview failed`, error);
    } finally {
        if (generation === previewGeneration) {
            state.isPreviewLoading = false;
            currentCanvas.stage.renderable = true;
            refreshPanel();
            if (!state.isPreviewEnabled && state.isPreviewActive)
                void setPreview(false);
        }
    }
}

async function configurePCs(): Promise<void> {
    if (!game.user.isGM) return;
    const content = document.createElement('div');
    const hint = document.createElement('p');
    hint.textContent =
        'Only these Actors (or tokens explicitly marked PC) share vision. This does not change Actor permissions or existing sight settings.';
    content.append(hint);
    const list = content.appendChild(document.createElement('div'));
    list.className = 'eom-roster';
    for (const actor of game.actors.contents.toSorted((a, b) =>
        a.name.localeCompare(b.name),
    )) {
        const label = list.appendChild(document.createElement('label'));
        const input = label.appendChild(document.createElement('input'));
        input.type = 'checkbox';
        input.name = 'pcActorIds';
        input.value = actor.id;
        // DialogV2 serializes content.innerHTML, so checked must be an attribute as well.
        if (state.pcActorIds.has(actor.id)) input.setAttribute('checked', '');
        label.append(document.createTextNode(`${actor.name} · ${actor.type}`));
    }
    await foundry.applications.api.DialogV2.prompt({
        window: { title: 'Configure PCs · Shared vision' },
        content,
        ok: {
            label: 'Save PCs',
            callback: async (event, button) => {
                void event;
                if (!button.form) return;
                // Read the rendered form, not the detached content serialized by DialogV2.
                const ids = new FormData(button.form)
                    .getAll('pcActorIds')
                    .filter((id): id is string => typeof id === 'string');
                await game.settings.set(
                    MODULE_ID,
                    'pcActorIds',
                    JSON.stringify(ids),
                );
            },
        },
        rejectClose: false,
    });
}

async function prepareScene(): Promise<void> {
    if (!game.user.isGM || !canvas?.scene) return;
    await canvas.scene.update({
        tokenVision: true,
        'fog.mode': CONST.FOG_EXPLORATION_MODES.SHARED,
    });
}

function addSceneControls(
    app: foundry.applications.sheets.SceneConfig<foundry.documents.Scene>,
    html: HTMLElement,
): void {
    if (!game.user.isGM || html.querySelector('[data-eom-scene]')) return;
    const group = document.createElement('div');
    group.className = 'form-group';
    group.dataset.eomScene = '';
    const label = group.appendChild(document.createElement('label'));
    label.textContent = 'Explored region';
    const input = label.appendChild(document.createElement('input'));
    input.type = 'checkbox';
    input.name = `flags.${MODULE_ID}.isExploredRegion`;
    input.checked =
        app.document.getFlag(MODULE_ID, 'isExploredRegion') === true;
    const hint = group.appendChild(document.createElement('p'));
    hint.className = 'hint';
    hint.textContent =
        'Show every level as explored. Does not reveal tokens or alter actual exploration history. Turning this off restores unexplored areas.';
    (
        html.querySelector('.tab[data-tab="visibility"]') ??
        html.querySelector('.standard-form') ??
        html
    ).append(group);
}

function addTokenControls(
    app: foundry.applications.sheets.TokenConfig,
    html: HTMLElement,
): void {
    if (!game.user.isGM || html.querySelector('[data-eom-token]')) return;
    const group = document.createElement('div');
    group.className = 'form-group';
    group.dataset.eomToken = '';
    const label = group.appendChild(document.createElement('label'));
    label.textContent = 'Shared vision role';
    const select = label.appendChild(document.createElement('select'));
    select.name = `flags.${MODULE_ID}.role`;
    for (const [value, text] of [
        ['inherit', 'Use configured PC Actor list'],
        ['pc', 'PC · share vision'],
        ['npc', 'NPC · never share vision'],
    ]) {
        select.add(new Option(text, value));
    }
    select.value = String(app.document.getFlag(MODULE_ID, 'role') ?? 'inherit');
    (
        html.querySelector('.tab[data-tab="identity"]') ??
        html.querySelector('.standard-form') ??
        html
    ).append(group);
}
