import { afterEach, describe, expect, it, vi } from 'vitest';
import { type ApplicationV2 } from '@client/applications/api/_module.mjs';
import {
    attachCompactPaperWindow,
    configureSwipePaperSheets,
    fitPaperWindow,
} from '../../../src/features/paper-sheet/paper-sheet-mobile.ts';

afterEach(() => vi.unstubAllGlobals());

describe('Paper viewport sizing', () => {
    it('opens within the actual portrait and short landscape viewports', () => {
        expect(fitPaperWindow(360, 800)).toEqual({
            left: 4,
            top: 4,
            width: 352,
            height: 792,
        });
        expect(fitPaperWindow(800, 360)).toEqual({
            left: 4,
            top: 4,
            width: 792,
            height: 352,
        });
    });

    it('fits a previously resized window without expanding either dimension', () => {
        expect(
            fitPaperWindow(390, 844, {
                left: 10,
                top: 60,
                width: 300,
                height: 500,
            }),
        ).toEqual({
            left: 10,
            top: 60,
            width: 300,
            height: 500,
        });
        expect(
            fitPaperWindow(800, 360, {
                left: 10,
                top: 80,
                width: 300,
                height: 500,
            }),
        ).toEqual({
            left: 10,
            top: 80,
            width: 300,
            height: 276,
        });
    });

    it('keeps the minimum-size window and resize corner reachable on a narrow phone', () => {
        expect(
            fitPaperWindow(240, 300, {
                left: 55,
                top: 75,
                width: 180,
                height: 220,
            }),
        ).toEqual({
            left: 4,
            top: 36,
            width: 232,
            height: 260,
        });
    });

    it('resizes with one finger after entering a compact viewport and releases listeners on close', () => {
        const viewport = { matches: false };
        const view = Object.assign(new EventTarget(), {
            innerWidth: 390,
            innerHeight: 844,
            matchMedia: () => viewport,
        });
        const handle = Object.assign(new EventTarget(), {
            nodeType: 1,
            setPointerCapture: vi.fn(),
            classList: { add: vi.fn() },
        });
        const setPosition = vi.fn();
        const app = {
            rendered: true,
            element: {
                ownerDocument: { defaultView: view },
                getBoundingClientRect: () => ({
                    left: 4,
                    top: 4,
                    width: 382,
                    height: 836,
                }),
            },
            window: { resize: handle },
            setPosition,
        } as unknown as ApplicationV2;
        const release = attachCompactPaperWindow(app);
        const pointer = (name: string, clientX: number, clientY: number) => {
            handle.dispatchEvent(
                Object.assign(new Event(name, { cancelable: true }), {
                    pointerId: 3,
                    pointerType: 'touch',
                    isPrimary: true,
                    clientX,
                    clientY,
                }),
            );
        };
        pointer('pointerdown', 380, 830);
        expect(handle.setPointerCapture).not.toHaveBeenCalled();
        viewport.matches = true;
        pointer('pointerdown', 380, 830);
        pointer('pointermove', 310, 700);
        expect(handle.setPointerCapture).toHaveBeenCalledWith(3);
        expect(setPosition).toHaveBeenCalledExactlyOnceWith({
            left: 4,
            top: 4,
            width: 312,
            height: 706,
        });
        release?.();
        pointer('pointermove', 315, 700);
        view.innerWidth = 340;
        view.dispatchEvent(new Event('resize'));
        expect(setPosition).toHaveBeenCalledTimes(1);
    });
});

describe('Swipe VTT compatibility', () => {
    it('uses the Foundry sheet without altering Swipe preferences or other effective settings', () => {
        const isEnabled = vi.fn<(key: string) => boolean>(() => true);
        const settings = { getEffective: isEnabled };
        vi.stubGlobal('game', {
            modules: new Map([['swipe-vtt', { active: true }]]),
        });
        vi.stubGlobal('SwipeVTT', { SettingsManager: settings });
        configureSwipePaperSheets();
        expect(settings.getEffective('enableMobileSheets')).toBe(false);
        expect(isEnabled).not.toHaveBeenCalled();
        expect(settings.getEffective('closeSheetOnRoll')).toBe(true);
        expect(isEnabled).toHaveBeenCalledExactlyOnceWith('closeSheetOnRoll');
        expect(isEnabled.mock.contexts[0]).toBe(settings);
    });

    it('leaves Swipe untouched when its module is inactive', () => {
        const settings = { getEffective: () => true };
        vi.stubGlobal('game', {
            modules: new Map([['swipe-vtt', { active: false }]]),
        });
        vi.stubGlobal('SwipeVTT', { SettingsManager: settings });
        configureSwipePaperSheets();
        expect(settings.getEffective()).toBe(true);
    });
});
