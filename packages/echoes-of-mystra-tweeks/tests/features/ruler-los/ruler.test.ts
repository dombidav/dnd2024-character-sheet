import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerRuler } from '../../../src/features/ruler-los/ruler.ts';
import { state } from '../../../src/features/shared-vision/settings.ts';

class NativeRuler {
    constructor(public user: object) {}
    // boolean-name-exempt: native BaseRuler property.
    active = false;
    path: { x: number; y: number; elevation: number }[] = [];
    async draw(): Promise<void> {}
    _refresh(): void {}
    refresh(): void {
        this._refresh();
    }
    destroy(): void {}
}

function install() {
    const user = {};
    const collision = vi.fn().mockReturnValue({ x: 15, y: 0 });
    const destroy = vi.fn();
    const graphics = {
        clear: vi.fn(),
        lineStyle: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        beginFill: vi.fn(),
        drawCircle: vi.fn(),
        endFill: vi.fn(),
        destroy,
    };
    for (const key of [
        'clear',
        'lineStyle',
        'moveTo',
        'lineTo',
        'beginFill',
        'drawCircle',
        'endFill',
    ] as const)
        graphics[key].mockReturnValue(graphics);
    const config = {
        Canvas: {
            rulerClass: NativeRuler,
            polygonBackends: { sight: { testCollision: collision } },
        },
    };
    const hooks = new Map<string, () => void>();
    vi.stubGlobal('Hooks', {
        on: (name: string, handler: () => void) => hooks.set(name, handler),
    });
    vi.stubGlobal('game', { user });
    vi.stubGlobal('canvas', {
        ready: true,
        level: { id: 'ground' },
        controls: { addChild: (child: unknown) => child },
    });
    vi.stubGlobal('CONFIG', config);
    vi.stubGlobal('PIXI', {
        Graphics: class {
            constructor() {
                return graphics;
            }
        },
        Text: class {
            position = { set: vi.fn() };
            destroy = destroy;
        },
    });
    state.isLOSEnabled = true;
    registerRuler();
    return { config, user, collision, graphics, destroy, hooks };
}

describe('active straight ruler wall LOS', () => {
    afterEach(() => vi.unstubAllGlobals());
    it('tests only the last segment, without elevations, and releases its display on destruction', async () => {
        const { config, user, collision, graphics, destroy, hooks } = install();
        const ruler = new config.Canvas.rulerClass(user);
        await ruler.draw();
        ruler.active = true;
        ruler.path = [
            { x: 0, y: 0, elevation: 100 },
            { x: 10, y: 0, elevation: 200 },
            { x: 20, y: 0, elevation: 300 },
        ];
        ruler.refresh();
        expect(collision).toHaveBeenCalledExactlyOnceWith(
            { x: 10, y: 0 },
            { x: 20, y: 0 },
            {
                type: 'sight',
                mode: 'closest',
                level: { id: 'ground' },
                edgeTypes: { wall: true },
            },
        );
        expect(graphics.drawCircle).toHaveBeenCalledWith(15, 0, 6);
        ruler.active = false;
        ruler.refresh();
        expect(collision).toHaveBeenCalledTimes(1);
        ruler.destroy();
        hooks.get('updateWall')!();
        expect(collision).toHaveBeenCalledTimes(1);
        expect(destroy).toHaveBeenCalledTimes(2);
    });

    it('does no collision work for remote measurements or disabled feedback', () => {
        const { config, user, collision } = install();
        const remote = new config.Canvas.rulerClass({});
        remote.active = true;
        remote.refresh();
        const local = new config.Canvas.rulerClass(user);
        local.active = true;
        state.isLOSEnabled = false;
        local.refresh();
        expect(collision).not.toHaveBeenCalled();
    });
});
