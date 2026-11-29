// Side-on point-and-click scene: layered parallax, a walkable floor, click-to-walk,
// hotspots, exits and NPCs. Placeholder art is drawn procedurally from the scene palette
// until the AI-generated backgrounds from the art bible land.
import { useEffect, useRef } from 'react';
import { Application, Assets, Container, Graphics, Sprite, Text, type FederatedPointerEvent, type Texture } from 'pixi.js';
import type { Hotspot, SceneDef } from '../engine/types';
import { Puppet, RIGS, type RigDef } from './rig';
import { CutoutPuppet, type Actor } from './cutout';
import { FigurePuppet, type FigureRig } from './figure';
import { buildBackdrop, drawExit } from './backdrops';
import { buildLighting, radialTexture, sceneLights, vignetteTexture } from './lighting';
import { ambienceFor, buildAmbient, surfaceFor } from './ambient';
import { footstep, setAmbience } from '../audio/sound';
import { drawProp, propText } from './props';
import { PROP_CATALOG } from '../engine/content';

/**
 * Draw order: building facades, then wall and ceiling things, then floor objects sorted by
 * their base alongside the characters (who sort by their feet), then foreground objects.
 */
function depthOf(prop: string | undefined, y: number, h: number, front?: boolean): number {
  if (front) return 5000;
  const place = PROP_CATALOG[prop ?? '']?.place;
  if (place === 'facade') return -9;
  if (place === 'wall' || place === 'window' || place === 'mounted') return -6;
  if (place === 'ceiling') return -5;
  return y + h;
}
import { useSettings } from '../engine/settings';
import { STAGE_WALK_SPEED, useGame } from '../engine/store';

const VH = 1080;
const BASE_SCALE = 1.5; // characters ~40% of screen height
const SPEED = 520; // px per second

export interface SceneCallbacks {
  onHotspot(h: Hotspot, client: { x: number; y: number }): void;
  onExit(h: Hotspot): void;
  onBackground(): void;
  onMoved(x: number): void;
  hasSelectedItem(): boolean;
  onUseItem(h: Hotspot): void;
  talkingSpeaker(): string | null;
}

if (import.meta.env.DEV) (window as unknown as { __drawProp: typeof drawProp }).__drawProp = drawProp;

export function SceneView({ scene, startX, callbacks, art = {}, rigs = {} }: { scene: SceneDef; startX: number | null; callbacks: React.RefObject<SceneCallbacks>; art?: Record<string, string>; rigs?: Record<string, FigureRig> }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current!;
    const app = new Application();
    let disposed = false;
    let ready = false;
    let ro: ResizeObserver | null = null;
    let cleanupKeys = () => {};
    let dropLighting = () => {};

    (async () => {
      await app.init({ resizeTo: el, background: scene.palette.sky, antialias: true, autoDensity: true, resolution: Math.min(2, window.devicePixelRatio) });
      if (disposed) {
        app.destroy(true, { children: true });
        return;
      }
      ready = true;
      el.appendChild(app.canvas);
      // resizeTo only follows window resizes; also follow the host when the side menu
      // collapses or the deck opens.
      ro = new ResizeObserver(() => app.resize());
      ro.observe(el);
      if (import.meta.env.DEV) (globalThis as unknown as { __PIXI_APP__: Application }).__PIXI_APP__ = app;

      const pal = scene.palette;
      const W = scene.width;

      // AI-generated art overrides, when present (see docs/ART_PIPELINE.md).
      const sprite = async (key: string, x: number, y: number, w: number, h: number) => {
        const url = art[key];
        if (!url) return null;
        try {
          const tex = await Assets.load(url);
          const s = new Sprite(tex);
          s.position.set(x, y);
          s.width = w;
          s.height = h;
          return s;
        } catch {
          return null;
        }
      };
      // A prop's art plus any text it carries in the story (a sign's name, the HALCYON stencil).
      // The art keeps its own shape: it's fitted inside the box, standing on the box's bottom
      // edge (floor things) or centred in it (wall things), never stretched.
      const soft = radialTexture();
      const shadowUnder = (x: number, w: number, bottom: number) => {
        const s = new Sprite(soft);
        s.anchor.set(0.5);
        s.tint = 0x000000;
        s.alpha = 0.7;
        s.position.set(x + w / 2, bottom - 2);
        s.width = w * 1.15;
        s.height = Math.min(60, 18 + w * 0.08);
        return s;
      };
      const propArt = async (prop: string, x: number, y: number, w: number, h: number, label?: string) => {
        const s = await sprite(`props/${prop}`, x, y, w, h);
        if (!s) return null;
        const tw = s.texture.width;
        const th = s.texture.height;
        const k = Math.min(w / tw, h / th);
        s.width = tw * k;
        s.height = th * k;
        const place = PROP_CATALOG[prop]?.place;
        const grounded = place === 'floor' || place === 'facade';
        s.position.set(x + (w - s.width) / 2, grounded ? y + h - s.height : place === 'ceiling' ? y : y + (h - s.height) / 2);
        s.tint = 0xeef0f6;
        const c = new Container();
        if (place === 'wall' || place === 'mounted') {
          // hung on the wall: a soft drop shadow behind it
          const d = new Sprite(s.texture);
          d.position.set(s.x + 6, s.y + 9);
          d.width = s.width;
          d.height = s.height;
          d.tint = 0x000000;
          d.alpha = 0.4;
          c.addChild(d);
        }
        c.addChild(s);
        const words = propText(prop, x, y, w, h, pal.accent, label);
        if (words) c.addChild(words);
        return c;
      };
      const ground = (prop: string, x: number, y: number, w: number, h: number) => {
        const place = PROP_CATALOG[prop]?.place;
        if (place === 'floor') shadowsLayer.addChild(shadowUnder(x + w * 0.05, w * 0.9, y + h));
      };
      const shadowsLayer = new Container();
      const layerArt = async (layer: string, fallback: Container | null, width: number) => {
        const s = await sprite(`backgrounds/${scene.id}/${layer}`, -200, 0, width + 400, VH);
        if (!s) return fallback;
        const c = new Container();
        c.addChild(s);
        return c;
      };
      // Generated full-body figures replace the drawn rigs (see src/scene/cutout.ts).
      const figures = new Map<string, Texture>();
      for (const [key, url] of Object.entries(art)) {
        const m = /^characters\/([^/]+)\/scene$/.exec(key);
        if (!m) continue;
        try {
          figures.set(m[1], await Assets.load(url));
        } catch {
          // keep the rig
        }
      }
      const makeActor = (id: string, rig: RigDef): Actor => {
        const tex = figures.get(id);
        if (!tex) return new Puppet(rig);
        // with joints placed on the figure it bends and walks; without, it moves as one piece
        return rigs[id] ? new FigurePuppet(tex, rig, rigs[id]) : new CutoutPuppet(tex, rig);
      };
      if (disposed) return;

      // --- layers, from the scene's template (street, interior, station, waterfront)
      const viewport = new Container();
      app.stage.addChild(viewport);
      const bd = buildBackdrop(scene);
      const far = await layerArt('far', bd.far, W * 0.4 + 1920);
      const mid = await layerArt('mid', bd.mid, W * 0.7 + 1920);
      const backdrop = (await layerArt('back', null, W)) ?? bd.back;
      const fore = await layerArt('fore', bd.fore, W * 1.25 + 1920);
      if (disposed) return;
      const world = new Container();
      world.sortableChildren = true;
      for (const layer of [far, mid]) if (layer) viewport.addChild(layer);
      viewport.addChild(world);
      if (fore) viewport.addChild(fore);
      backdrop.zIndex = -10;
      world.addChild(backdrop);
      if (bd.lamps) {
        bd.lamps.zIndex = -4.5; // in front of ceiling pipes
        world.addChild(bd.lamps);
      }
      shadowsLayer.zIndex = -8; // on the floor, under everything that stands on it
      world.addChild(shadowsLayer);
      // Lighting: the light map shades everything in the world, the glow pass draws the lights.
      const lights = sceneLights(scene);
      const lighting = buildLighting(scene, app.renderer, lights);
      dropLighting = () => lighting.destroy();
      lighting.map.zIndex = 6000;
      lighting.glow.zIndex = 6100;
      world.addChild(lighting.map, lighting.glow);
      // Ambient motion (rain on the glass, steam, a moth, trains...) and the scene's sound.
      const ambient = buildAmbient(scene, lights);
      for (const l of ambient.layers) world.addChild(l);
      setAmbience(ambienceFor(scene));
      const surface = surfaceFor(scene);
      // Hover outlines sit above the lighting, so they read in the dark corners too.
      const overlay = new Container();
      overlay.zIndex = 7000;
      world.addChild(overlay);
      // Scenery, shadows and light never take clicks (and the wall's window mask would break
      // hit testing if it were tested).
      for (const c of [backdrop, shadowsLayer, lighting.map, lighting.glow, overlay, bd.lamps, far, mid, fore]) if (c) c.eventMode = 'none';

      // Every placed object, for the layout test (dev only): id, prop, declared box, node.
      const placed: { id: string; prop: string; rect: [number, number, number, number]; node: Container }[] = [];
      if (import.meta.env.DEV) (window as unknown as { __SCENE_OBJECTS: typeof placed }).__SCENE_OBJECTS = placed;

      // Decor: props that set the scene but can't be clicked.
      for (const [i, d] of (scene.decor ?? []).entries()) {
        const node = (await propArt(d.prop, d.x, d.y, d.w, d.h, d.label)) ?? drawProp(d.prop, d.x, d.y, d.w, d.h, pal.accent, d.label);
        if (!d.front) ground(d.prop, d.x, d.y, d.w, d.h);
        node.zIndex = depthOf(d.prop, d.y, d.h, d.front);
        world.addChild(node);
        placed.push({ id: `decor[${i}] ${d.prop}`, prop: d.prop, rect: [d.x, d.y, d.w, d.h], node });
      }
      if (disposed) return;

      // Splashes where rain hits the floor.
      const splashes = new Graphics();
      splashes.zIndex = -4;
      world.addChild(splashes);
      const drops2 = Array.from({ length: 26 }, () => ({ x: Math.random() * W, y: scene.walkable.y_min + Math.random() * (VH - scene.walkable.y_min), t: Math.random() }));

      // --- hover label
      const label = new Text({ text: '', style: { fontFamily: 'Space Grotesk, sans-serif', fontSize: 26, fill: '#ffffff', stroke: { color: '#05060c', width: 5 } } });
      label.anchor.set(0.5, 1);
      label.zIndex = 10000;
      label.visible = false;
      world.addChild(label);

      // --- player
      const juno = makeActor('juno', RIGS.juno);
      world.addChild(juno.root);
      const pos = { x: startX ?? scene.spawn.x, y: scene.spawn.y };
      let target: { x: number; y: number } | null = null;
      let onArrive: (() => void) | null = null;
      let facing = 1;

      const clampX = (x: number) => Math.max(scene.walkable.x_min, Math.min(scene.walkable.x_max, x));
      const clampY = (y: number) => Math.max(scene.walkable.y_min, Math.min(scene.walkable.y_max, y));
      // Depth: towards the back of the floor a character is smaller, by the same perspective the
      // floor is drawn with (its vanishing point is 700 px above the foot of the wall,
      // src/scene/backdrops.ts), and a little darker and bluer, further from the light.
      const vanish = scene.walkable.y_min - 30 - 700;
      const depth = (y: number) => (y - vanish) / (scene.walkable.y_max - vanish);
      const distance = (y: number) => 1 - Math.max(0, Math.min(1, (y - scene.walkable.y_min) / (scene.walkable.y_max - scene.walkable.y_min)));
      const shadeAt = (y: number) => {
        const k = distance(y);
        const rg = Math.round(255 * (1 - 0.16 * k));
        return (rg << 16) | (rg << 8) | Math.round(255 * (1 - 0.1 * k));
      };

      const walkTo = (x: number, y: number, then?: () => void) => {
        target = { x: clampX(x), y: clampY(y) };
        onArrive = then ?? null;
      };

      // --- hotspots and NPCs
      const npcs: { puppet: Actor; id: string }[] = [];
      const outlines: { outline: Graphics; h: Hotspot }[] = [];
      let hovered: string | null = null;
      // Hold Tab to reveal every hotspot with its name.
      const revealLabels = new Container();
      revealLabels.zIndex = 9999;
      revealLabels.visible = false;
      world.addChild(revealLabels);
      for (const h of scene.hotspots) {
        const t = new Text({ text: h.name, style: { fontFamily: 'Space Grotesk, sans-serif', fontSize: 22, fill: '#ffffff', stroke: { color: '#05060c', width: 5 } } });
        t.anchor.set(0.5, 1);
        t.position.set(h.x + h.w / 2, h.y - 14);
        revealLabels.addChild(t);
      }
      let revealing = false;
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Tab' && !(e.target instanceof HTMLTextAreaElement) && !(e.target instanceof HTMLInputElement)) {
          e.preventDefault();
          revealing = true;
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === 'Tab') revealing = false;
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      cleanupKeys = () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      };
      for (const h of scene.hotspots) {
        const node = new Container();
        node.eventMode = 'static';
        node.cursor = 'pointer';
        const g = new Graphics();
        if (h.kind === 'npc') {
          const rigId = h.rig ?? (RIGS[h.id] ? h.id : 'generic');
          const p = makeActor(h.id, RIGS[rigId]);
          const s = BASE_SCALE * depth(h.y + h.h);
          p.root.scale.set(-s, s); // face left, towards the entrance
          p.root.position.set(h.x + h.w / 2, h.y + h.h - p.def.feet * s);
          p.root.tint = shadeAt(h.y + h.h);
          node.addChild(p.root);
          npcs.push({ puppet: p, id: h.id });
          g.rect(h.x, h.y, h.w, h.h).fill({ color: 0xffffff, alpha: 0.001 });
        } else if (h.kind === 'exit') {
          // A doorway (or a signpost outdoors) with a chevron plaque; the name shows on hover.
          node.addChild(drawExit(scene, h));
          g.rect(h.x, h.y, h.w, h.h).fill({ color: 0xffffff, alpha: 0.001 }); // hit area
        } else {
          const art = await propArt(h.prop ?? h.id, h.x, h.y, h.w, h.h, h.label);
          if (disposed) return; // the scene was left while its art loaded
          const drawn = art ?? drawProp(h.prop ?? '', h.x, h.y, h.w, h.h, pal.accent, h.label);
          ground(h.prop ?? '', h.x, h.y, h.w, h.h);
          node.addChild(drawn);
          placed.push({ id: h.id, prop: h.prop ?? '', rect: [h.x, h.y, h.w, h.h], node: drawn });
          g.rect(h.x, h.y, h.w, h.h).fill({ color: 0xffffff, alpha: 0.001 }); // hit area
        }
        // Glow outline on hover (and while Tab is held), instead of a permanent box.
        const outline = new Graphics();
        outline.roundRect(h.x - 8, h.y - 8, h.w + 16, h.h + 16, 12).stroke({ width: 3, color: pal.accent, alpha: 0.95 });
        outline.roundRect(h.x - 12, h.y - 12, h.w + 24, h.h + 24, 16).stroke({ width: 8, color: pal.accent, alpha: 0.18 });
        outline.visible = false;
        overlay.addChild(outline);
        outlines.push({ outline, h });
        node.addChildAt(g, 0);
        node.zIndex = h.kind === 'npc' ? h.y + h.h : h.kind === 'exit' ? -7 : depthOf(h.prop, h.y, h.h);
        node.on('pointerover', () => {
          label.text = h.name;
          label.position.set(h.x + h.w / 2, h.y - 14);
          label.visible = true;
          hovered = h.id;
        });
        node.on('pointerout', () => {
          label.visible = false;
          if (hovered === h.id) hovered = null;
        });
        node.on('pointertap', (e: FederatedPointerEvent) => {
          e.stopPropagation();
          const client = { x: e.clientX, y: e.clientY };
          const standX = h.x + h.w / 2 + (h.kind === 'npc' ? -h.w * 0.9 : 0);
          walkTo(standX, Math.max(pos.y, scene.walkable.y_min + 40), () => {
            facing = h.x + h.w / 2 >= pos.x ? 1 : -1;
            const cb = callbacks.current!;
            if (h.kind === 'exit') cb.onExit(h);
            else if (cb.hasSelectedItem()) cb.onUseItem(h);
            else cb.onHotspot(h, client);
          });
        });
        world.addChild(node);
      }

      if (disposed) return;

      // --- input on empty space: walk there
      app.stage.eventMode = 'static';
      app.stage.hitArea = app.screen;
      app.stage.on('pointertap', (e: FederatedPointerEvent) => {
        callbacks.current?.onBackground();
        const p = world.toLocal(e.global);
        walkTo(p.x, p.y);
      });

      // --- rain (screen space), only where there's open sky
      const outdoors = (scene.template ?? 'street') === 'street' || scene.template === 'waterfront';
      const rain = new Graphics();
      rain.visible = outdoors;
      app.stage.addChild(rain);

      // --- a vignette, darkening the corners of the screen
      const vignette = new Sprite(vignetteTexture());
      vignette.eventMode = 'none';
      app.stage.addChild(vignette);

      // --- edge arrows: shown while more of the scene lies off screen
      const edges = new Graphics();
      app.stage.addChild(edges);
      const drawEdge = (x: number, y: number, dir: number, alpha: number) => {
        edges.moveTo(x - 10 * dir, y - 18).lineTo(x + 6 * dir, y).lineTo(x - 10 * dir, y + 18).stroke({ width: 5, color: pal.accent, alpha, cap: 'round', join: 'round' });
      };
      let pulse = 0;
      const drops = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(), v: 0.9 + Math.random() * 0.8 }));

      // --- stage actors placed by cutscenes and stage effects
      const actors = new Map<string, Actor>();
      const actorY = scene.walkable.y_min + (scene.walkable.y_max - scene.walkable.y_min) * 0.35;
      let camSmooth: number | null = null;

      // Footsteps, in time with the walk cycle (src/scene/figure.ts strides at 8.5 rad/s, a foot
      // landing every half turn), panned to where the walker is on screen.
      const steps = new Map<string, number>();
      let view = { cx: pos.x, half: 960 };
      const stepAt = (id: string, x: number, vol: number, dt: number) => {
        let c = (steps.get(id) ?? 0.7) + (dt * 8.5) / Math.PI;
        if (c >= 1) {
          c -= 1;
          footstep(surface, (x - view.cx) / view.half, vol);
        }
        steps.set(id, c);
      };

      let lastReported = pos.x;
      app.ticker.add((t) => {
        const dt = t.deltaMS / 1000;
        const still = useSettings.getState().reducedMotion;
        // movement
        if (target) {
          const dx = target.x - pos.x;
          const dy = target.y - pos.y;
          const dist = Math.hypot(dx, dy);
          const step = SPEED * dt;
          if (dist <= step) {
            pos.x = target.x;
            pos.y = target.y;
            target = null;
            const fn = onArrive;
            onArrive = null;
            fn?.();
          } else {
            pos.x += (dx / dist) * step;
            pos.y += (dy / dist) * step * 0.6;
            if (Math.abs(dx) > 2) facing = dx > 0 ? 1 : -1;
          }
        }
        juno.anim = target ? 'walk' : callbacks.current?.talkingSpeaker() === 'juno' ? 'talk' : 'idle';
        if (target) stepAt('juno', pos.x, 1, dt);
        else steps.delete('juno');
        juno.update(dt);
        const s = BASE_SCALE * depth(pos.y);
        juno.root.scale.set(s * facing, s);
        juno.root.position.set(pos.x, pos.y - juno.def.feet * s);
        juno.root.tint = shadeAt(pos.y);
        juno.root.zIndex = pos.y + 1;

        const speaking = callbacks.current?.talkingSpeaker();
        for (const n of npcs) {
          n.puppet.anim = speaking === n.id ? 'talk' : 'idle';
          n.puppet.update(dt);
        }

        const stage = useGame.getState().stage;
        for (const [id, puppet] of actors) {
          if (!stage.actors[id]) {
            world.removeChild(puppet.root);
            puppet.root.destroy({ children: true });
            actors.delete(id);
          }
        }
        for (const [id, a] of Object.entries(stage.actors)) {
          let puppet = actors.get(id);
          if (!puppet) {
            puppet = makeActor(id, RIGS[id] ?? RIGS.generic);
            (puppet.root as unknown as { stageX: number }).stageX = a.x;
            actors.set(id, puppet);
            world.addChild(puppet.root);
          }
          const holder = puppet.root as unknown as { stageX: number };
          const dx = a.target - holder.stageX;
          const step = STAGE_WALK_SPEED * dt;
          let walking = false;
          if (Math.abs(dx) > step) {
            holder.stageX += Math.sign(dx) * step;
            walking = true;
          } else if (holder.stageX !== a.target) {
            holder.stageX = a.target;
            useGame.getState().actorArrived(id);
          }
          puppet.anim = walking ? 'walk' : speaking === id ? 'talk' : 'idle';
          puppet.update(dt);
          const as = BASE_SCALE * depth(actorY);
          const face = walking ? Math.sign(dx) : a.face;
          puppet.root.scale.set(as * face, as);
          puppet.root.position.set(holder.stageX, actorY - puppet.def.feet * as);
          puppet.root.tint = shadeAt(actorY);
          puppet.root.zIndex = actorY;
          if (walking) stepAt(id, holder.stageX, 0.6, dt);
          else steps.delete(id);
        }

        // camera: fit height, follow the player horizontally
        const scale = app.screen.height / VH;
        const viewW = app.screen.width / scale;
        // The camera follows the player unless a cutscene is directing it.
        const focus = stage.camera ?? pos.x;
        const want = W <= viewW ? (W - viewW) / 2 : Math.max(0, Math.min(W - viewW, focus - viewW / 2));
        camSmooth = camSmooth === null || still ? want : camSmooth + (want - camSmooth) * Math.min(1, dt * (stage.camera !== null ? 2.2 : 8));
        const camX = camSmooth;
        viewport.scale.set(scale);
        world.x = -camX;
        if (far) far.x = -camX * 0.2 - 200;
        if (mid) mid.x = -camX * 0.5 - 200;
        if (fore) fore.x = -camX * 1.25;

        view = { cx: camX + viewW / 2, half: viewW / 2 };
        if (!still) ambient.update(Math.min(dt, 0.1), view);
        for (const o of outlines) o.outline.visible = revealing || hovered === o.h.id;
        vignette.width = app.screen.width;
        vignette.height = app.screen.height;
        if (!still) lighting.update(performance.now() / 1000);
        revealLabels.visible = revealing;
        label.visible = !revealing && hovered !== null;

        // rain splashes on the floor
        splashes.clear();
        if (!still && outdoors) {
          for (const d of drops2) {
            d.t += dt * 2.2;
            if (d.t > 1) {
              d.t = 0;
              d.x = Math.random() * W;
              d.y = scene.walkable.y_min + Math.random() * (VH - scene.walkable.y_min);
            }
            splashes.ellipse(d.x, d.y, 4 + d.t * 18, 1 + d.t * 4).stroke({ width: 1.5, color: '#9fdcff', alpha: 0.35 * (1 - d.t) });
          }
        }

        // edge arrows
        if (!still) pulse += dt;
        edges.clear();
        const a = 0.35 + 0.35 * Math.abs(Math.sin(pulse * 2.4));
        const midY = app.screen.height * 0.55;
        if (camX > 4) drawEdge(22, midY, -1, a);
        if (W > viewW && camX < W - viewW - 4) drawEdge(app.screen.width - 22, midY, 1, a);

        // rain
        rain.clear();
        const sw = app.screen.width;
        const sh = app.screen.height;
        for (const d of drops) {
          if (still) {
            rain.moveTo(d.x * sw, d.y * sh).lineTo(d.x * sw - 2, d.y * sh + 8 * d.v);
            continue;
          }
          d.y += d.v * dt * 1.4;
          d.x -= dt * 0.08;
          if (d.y > 1) {
            d.y = -0.05;
            d.x = Math.random() * 1.1;
          }
          if (d.x < -0.05) d.x = 1.05;
          rain.moveTo(d.x * sw, d.y * sh).lineTo(d.x * sw - 4, d.y * sh + 18 * d.v);
        }
        rain.stroke({ width: 1.2, color: '#9fdcff', alpha: 0.28 });

        if (Math.abs(pos.x - lastReported) > 40 && !target) {
          lastReported = pos.x;
          callbacks.current?.onMoved(Math.round(pos.x));
        }
      });
    })();

    return () => {
      disposed = true;
      ro?.disconnect();
      cleanupKeys();
      dropLighting();
      if (ready) app.destroy(true, { children: true });
    };
    // Rebuild only when the scene changes; startX is read once on entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.id]);

  return <div className="scene-host" ref={host} />;
}
