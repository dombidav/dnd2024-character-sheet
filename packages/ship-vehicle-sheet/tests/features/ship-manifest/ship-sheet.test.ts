import { type HandlebarsRenderOptions } from '@client/applications/api/handlebars-application.mjs';
import { afterEach, expect, it, vi } from 'vitest';
import { registerShipSheet } from '../../../src/features/ship-manifest/ship-sheet.ts';

afterEach(() => vi.unstubAllGlobals());

class ActorSheetMock {
    static DEFAULT_OPTIONS: Pick<HandlebarsRenderOptions, 'position'>;
    element = { ownerDocument: { defaultView: window } };
    // boolean-name-exempt: Mirrors the Foundry ApplicationV2 rendered property.
    rendered = true;
    // boolean-name-exempt: Mirrors the Foundry ApplicationV2 minimized property.
    minimized = false;
    setPosition = vi.fn();
    preRender = vi.fn();

    async _preFirstRender(context: object, options: HandlebarsRenderOptions) {
        this.preRender(context, options);
    }

    async _onFirstRender() {}
    _onClose() {}
}

function makeSheet(view: object) {
    const registerSheet =
        vi.fn<
            (_actor: unknown, _id: string, sheet: typeof ActorSheetMock) => void
        >();
    vi.stubGlobal('Actor', class {});
    vi.stubGlobal('CONST', { DOCUMENT_OWNERSHIP_LEVELS: { OBSERVER: 2 } });
    vi.stubGlobal('foundry', {
        applications: {
            api: {
                HandlebarsApplicationMixin: (base: typeof ActorSheetMock) =>
                    base,
            },
            sheets: { ActorSheetV2: ActorSheetMock },
            apps: { DocumentSheetConfig: { registerSheet } },
        },
    });
    vi.stubGlobal('window', view);
    registerShipSheet();
    const Sheet = registerSheet.mock.calls[0]![2];
    return { sheet: new Sheet(), position: Sheet.DEFAULT_OPTIONS.position };
}

it.each([
    {
        label: 'a phone with browser chrome',
        isCompact: true,
        visualViewport: {
            width: 400,
            height: 800,
            offsetLeft: 0,
            offsetTop: 10,
        },
        position: { width: 360, height: 720, left: 20, top: 50 },
    },
    {
        label: 'a phone without the Visual Viewport API',
        isCompact: true,
        visualViewport: undefined,
        position: { width: 360, height: 810, left: 20, top: 45 },
    },
    {
        label: 'a desktop',
        isCompact: false,
        visualViewport: undefined,
        position: { width: 930, height: 690 },
    },
])('sets the initial Ship Manifest size on $label', async (scenario) => {
    const { sheet, position } = makeSheet({
        matchMedia: () => ({ matches: scenario.isCompact }),
        visualViewport: scenario.visualViewport,
        innerWidth: 400,
        innerHeight: 900,
    });

    const options = { position } as HandlebarsRenderOptions;
    await sheet._preFirstRender({}, options);

    expect(sheet.preRender).toHaveBeenCalledOnce();
    expect(options.position).toEqual(scenario.position);
});

it('recenters after rotating both ways and stops listening on close', async () => {
    const orientation = new EventTarget();
    const viewport = { width: 400, height: 800, offsetLeft: 0, offsetTop: 0 };
    const requestAnimationFrame = vi
        .fn<(_callback: FrameRequestCallback) => number>()
        .mockReturnValue(1);
    const cancelAnimationFrame = vi.fn();
    const { sheet } = makeSheet({
        visualViewport: viewport,
        matchMedia: (query: string) =>
            query === '(orientation: landscape)'
                ? orientation
                : { matches: true },
        requestAnimationFrame,
        cancelAnimationFrame,
    });
    await sheet._onFirstRender();

    for (const [width, height] of [
        [800, 400],
        [400, 800],
    ] as const) {
        Object.assign(viewport, { width, height });
        orientation.dispatchEvent(new Event('change'));
        requestAnimationFrame.mock.lastCall?.[0](0);
        expect(sheet.setPosition).toHaveBeenLastCalledWith({
            width: width * 0.9,
            height: height * 0.9,
            left: width * 0.05,
            top: height * 0.05,
        });
    }
    expect(sheet.setPosition).toHaveBeenCalledTimes(2);
    orientation.dispatchEvent(new Event('change'));
    sheet._onClose();
    orientation.dispatchEvent(new Event('change'));
    expect(cancelAnimationFrame).toHaveBeenCalledExactlyOnceWith(1);
    expect(requestAnimationFrame).toHaveBeenCalledTimes(3);
});
