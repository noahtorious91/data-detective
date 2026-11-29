// A character drawn from one generated full-body image (art/characters/<id>/scene.webp) instead
// of the procedural rig. It has no moving limbs, so the life comes from the whole figure:
// breathing while idle, a small nod while talking, and a bounce and lean while walking.
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { Puppet, type RigDef } from './rig';

/** What the scene needs from any character, rigged or cut-out. */
export interface Actor {
  root: Container;
  anim: string;
  def: { feet: number };
  update(dt: number): void;
}

/** The rig's height from the top of its head to the soles of its feet, in rig units. */
const heights = new Map<string, number>();
export function rigHeight(rig: RigDef): number {
  let h = heights.get(rig.id);
  if (h === undefined) {
    const p = new Puppet(rig);
    const b = p.root.getLocalBounds();
    h = rig.feet - b.y;
    p.root.destroy({ children: true });
    heights.set(rig.id, h);
  }
  return h;
}

export class CutoutPuppet implements Actor {
  root = new Container();
  anim = 'idle';
  def: { feet: number };
  private body: Sprite;
  private base: number;
  private time = Math.random() * 10;

  /** Sized to the rig it replaces, so placement, scale and hit boxes stay the same. */
  constructor(texture: Texture, rig: RigDef) {
    this.def = { feet: rig.feet };
    const height = rigHeight(rig);
    const shadow = new Graphics().ellipse(0, rig.feet, height * 0.16, height * 0.025).fill({ color: '#000000', alpha: 0.35 });
    this.root.addChild(shadow);
    this.body = new Sprite(texture);
    this.body.anchor.set(0.5, 1); // pivot at the feet
    this.body.tint = 0xeef0f6; // the scene's light map does the rest of the shading
    this.base = height / texture.height;
    this.body.scale.set(this.base);
    this.body.position.set(0, rig.feet);
    this.root.addChild(this.body);
  }

  update(dt: number) {
    this.time += dt;
    const t = this.time;
    let squash = 1 + Math.sin(t * 2.1) * 0.006; // breathing
    let lift = 0;
    let tilt = 0;
    if (this.anim === 'walk') {
      const step = t * 9;
      lift = -Math.abs(Math.sin(step)) * 7;
      tilt = 0.03 + Math.sin(step) * 0.012; // lean into the walk
      squash = 1 - Math.abs(Math.cos(step)) * 0.012;
    } else if (this.anim === 'talk') {
      tilt = Math.sin(t * 5.3) * 0.01;
      lift = -Math.abs(Math.sin(t * 7.1)) * 1.5;
    }
    this.body.scale.set(this.base, this.base * squash);
    this.body.position.y = this.def.feet + lift;
    this.body.rotation = tilt;
  }
}
