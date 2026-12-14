import { type HandlebarsRenderOptions } from '@client/applications/api/handlebars-application.mjs';
import { afterEach, expect, it, vi } from 'vitest';
import { registerShipSheet } from '../../../src/features/ship-manifest/ship-sheet.ts';

afterEach(() => vi.unstubAllGlobals());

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
    const onBaseRender = vi.fn();
    class ActorSheetMock {
        static DEFAULT_OPTIONS: Pick<HandlebarsRenderOptions, 'position'>;

        async _preFirstRender(
            context: object,
            options: HandlebarsRenderOptions,
        ) {
            onBaseRender(context, options);
        }
    }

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
    vi.stubGlobal('window', {
        matchMedia: () => ({ matches: scenario.isCompact }),
        visualViewport: scenario.visualViewport,
        innerWidth: 400,
        innerHeight: 900,
    });

    registerShipSheet();
    const Sheet = registerSheet.mock.calls[0]![2];
    const options = {
        position: Sheet.DEFAULT_OPTIONS.position,
    } as HandlebarsRenderOptions;
    await new Sheet()._preFirstRender({}, options);

    expect(onBaseRender).toHaveBeenCalledOnce();
    expect(options.position).toEqual(scenario.position);
});
