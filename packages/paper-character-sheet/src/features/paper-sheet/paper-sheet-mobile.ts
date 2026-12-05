import { type ApplicationPosition } from '@client/applications/_types.mjs';
import { type ApplicationV2 } from '@client/applications/api/_module.mjs';

const compactViewport =
    '(max-width: 640px), (max-height: 480px), (pointer: coarse)';
const edgeGap = 4;

export function isCompactPaperViewport(
    view: Pick<Window, 'matchMedia'>,
): boolean {
    return view.matchMedia(compactViewport).matches;
}

export function fitPaperWindow(
    viewportWidth: number,
    viewportHeight: number,
    position: Partial<ApplicationPosition> = {},
) {
    const maxWidth = Math.max(1, viewportWidth - edgeGap * 2);
    const maxHeight = Math.max(1, viewportHeight - edgeGap * 2);
    const left = Math.max(
        edgeGap,
        Math.min(
            position.left ?? edgeGap,
            viewportWidth - edgeGap - Math.min(256, maxWidth),
        ),
    );
    const top = Math.max(
        edgeGap,
        Math.min(
            position.top ?? edgeGap,
            viewportHeight - edgeGap - Math.min(260, maxHeight),
        ),
    );
    const width = Math.min(
        viewportWidth - left - edgeGap,
        Math.max(
            Math.min(256, maxWidth),
            typeof position.width === 'number' ? position.width : maxWidth,
        ),
    );
    const height = Math.min(
        viewportHeight - top - edgeGap,
        Math.max(
            Math.min(260, maxHeight),
            typeof position.height === 'number' ? position.height : maxHeight,
        ),
    );
    return { left, top, width, height };
}

export function attachCompactPaperWindow(
    app: ApplicationV2,
): (() => void) | undefined {
    const view = app.element.ownerDocument.defaultView;
    if (!view) return;
    const viewport = view.matchMedia(compactViewport);
    const controller = new AbortController();
    const { signal } = controller;
    view.addEventListener(
        'resize',
        () => {
            if (!viewport.matches || !app.rendered || app.minimized) return;
            const { left, top, width, height } =
                app.element.getBoundingClientRect();
            const position = fitPaperWindow(view.innerWidth, view.innerHeight, {
                left,
                top,
                width,
                height,
            });
            if (
                position.left !== left ||
                position.top !== top ||
                position.width !== width ||
                position.height !== height
            ) {
                app.setPosition(position);
            }
        },
        { signal },
    );

    // Foundry v14 exposes the frame's resize handle, which is missing in the installed declaration.
    const resize: unknown = Reflect.get(app.window, 'resize');
    let activeDrag: AbortController | undefined;
    if (
        resize &&
        typeof resize === 'object' &&
        'nodeType' in resize &&
        resize.nodeType === 1
    ) {
        const handle = resize as HTMLElement;
        handle.classList.add('paper-touch-resize');
        handle.addEventListener(
            'pointerdown',
            (event) => {
                if (
                    !viewport.matches ||
                    event.pointerType === 'mouse' ||
                    !event.isPrimary
                )
                    return;
                event.preventDefault();
                event.stopImmediatePropagation();
                activeDrag?.abort();
                const drag = new AbortController();
                activeDrag = drag;
                const pointer = event.pointerId;
                const { clientX, clientY } = event;
                const { left, top, width, height } =
                    app.element.getBoundingClientRect();
                handle.setPointerCapture(pointer);
                handle.addEventListener(
                    'pointermove',
                    (move) => {
                        if (move.pointerId !== pointer) return;
                        app.setPosition(
                            fitPaperWindow(view.innerWidth, view.innerHeight, {
                                left,
                                top,
                                width: width + move.clientX - clientX,
                                height: height + move.clientY - clientY,
                            }),
                        );
                    },
                    { signal: drag.signal },
                );
                handle.addEventListener(
                    'lostpointercapture',
                    () => drag.abort(),
                    { signal: drag.signal, once: true },
                );
            },
            { capture: true, signal },
        );
    }

    return () => {
        controller.abort();
        activeDrag?.abort();
    };
}

export function configureSwipePaperSheets(): void {
    if (!game.modules?.get('swipe-vtt')?.active) return;
    const swipe: unknown = Reflect.get(globalThis, 'SwipeVTT');
    if (!swipe || typeof swipe !== 'object' || !('SettingsManager' in swipe))
        return;
    const settings = swipe.SettingsManager;
    if (
        !settings ||
        (typeof settings !== 'function' && typeof settings !== 'object') ||
        !('getEffective' in settings) ||
        typeof settings.getEffective !== 'function'
    )
        return;
    // Swipe 2.12.4 uses this effective setting for its render hooks, token taps,
    // carousel and premium sheet registration. Keep the saved Swipe settings intact.
    const getEffective = settings.getEffective;
    settings.getEffective = function (
        this: unknown,
        key: unknown,
        ...args: unknown[]
    ): unknown {
        return key === 'enableMobileSheets'
            ? false
            : Reflect.apply(getEffective, this, [key, ...args]);
    };
}
