import { state } from '../shared-vision/settings.ts';
import { MODULE_ID } from '../../module-id.ts';
import { type LOSFeedback } from './ruler.types.js';

const AMBER = 0xe7ad3d;
const rulers = new Set<LOSFeedback>();

export function registerRuler(): void {
    const BaseRuler = CONFIG.Canvas.rulerClass;
    class LOSRuler extends BaseRuler {
        private losGraphics: PIXI.Graphics | undefined;
        private losLabel: PIXI.Text | undefined;

        override async draw(): Promise<void> {
            await super.draw();
            rulers.add(this);
        }

        protected override _refresh(): void {
            super._refresh();
            this.clearLOS();
            if (
                !state.isLOSEnabled ||
                this.user !== game.user ||
                !this.active ||
                !canvas?.ready
            )
                return;
            const origin = this.path.at(-2);
            const destination = this.path.at(-1);
            if (!origin || !destination) return;
            // The native backend uses the viewed level's indexed wall edges and door states.
            // Deliberately omit elevations and surface tests: this is 2D wall LOS, not 3D vision.
            const options = {
                type: 'sight',
                mode: 'closest',
                level: canvas.level,
                edgeTypes: { wall: true },
            } as const;
            const hit = CONFIG.Canvas.polygonBackends.sight.testCollision(
                { x: origin.x, y: origin.y },
                { x: destination.x, y: destination.y },
                options,
            );
            // PolygonVertex's upstream declaration omits its inherited point coordinates.
            if (
                !hit ||
                !('x' in hit) ||
                !('y' in hit) ||
                typeof hit.x !== 'number' ||
                typeof hit.y !== 'number'
            )
                return;
            this.losGraphics ??= canvas.controls.addChild(new PIXI.Graphics());
            this.losLabel ??= canvas.controls.addChild(
                new PIXI.Text('Broken line of sight', {
                    fontSize: 16,
                    fill: AMBER,
                    stroke: 0x000000,
                    strokeThickness: 4,
                }),
            );
            this.losGraphics
                .lineStyle(4, AMBER, 0.95)
                .moveTo(origin.x, origin.y)
                .lineTo(destination.x, destination.y)
                .lineStyle(2, 0x151515)
                .beginFill(AMBER)
                .drawCircle(hit.x, hit.y, 6)
                .endFill();
            this.losLabel.position.set(hit.x + 10, hit.y + 10);
            this.losLabel.visible = true;
        }

        clearLOS(): void {
            this.losGraphics?.clear();
            if (this.losLabel) this.losLabel.visible = false;
        }

        override destroy(): void {
            rulers.delete(this);
            this.losGraphics?.destroy();
            this.losLabel?.destroy();
            super.destroy();
        }
    }
    CONFIG.Canvas.rulerClass = LOSRuler;
    // Only wall/level changes during active measurement cause a new collision test.
    for (const event of ['createWall', 'updateWall', 'deleteWall']) {
        Hooks.on(event, () => {
            for (const ruler of rulers) ruler.refresh();
        });
    }
    Hooks.on(`${MODULE_ID}.settingsChanged`, () => {
        if (!state.isLOSEnabled) for (const ruler of rulers) ruler.clearLOS();
    });
}
