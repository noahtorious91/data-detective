// Side-on point-and-click scene: layered parallax, a walkable floor, click-to-walk,
// hotspots, exits and NPCs. Placeholder art is drawn procedurally from the scene palette
// until the AI-generated backgrounds from the art bible land.
import { useEffect, useRef } from 'react';
import { Application, Container, Graphics, Text, type FederatedPointerEvent } from 'pixi.js';
import type { Hotspot, SceneDef } from '../engine/types';
import { Puppet, RIGS } from './rig';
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

function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function skyline(scene: SceneDef, color: string, heightFrac: number, width: number, seed: string, neon: string[]): Container {
  const r = rng(seed);
  const c = new Container();
  const g = new Graphics();
  let x = -200;
  while (x < width + 200) {
    const w = 80 + r() * 180;
    const h = VH * heightFrac * (0.45 + r() * 0.55);
    const top = scene.walkable.y_min - 20 - h;
    g.rect(x, top, w, h + 40).fill(color);
    // windows
    for (let wy = top + 20; wy < scene.walkable.y_min - 40; wy += 34) {
      for (let wx = x + 12; wx < x + w - 16; wx += 26) {
        if (r() < 0.22) g.rect(wx, wy, 10, 14).fill({ color: neon[Math.floor(r() * neon.length)], alpha: 0.35 + r() * 0.4 });
      }
    }
    if (r() < 0.25) g.rect(x + w * 0.2, top + 30, w * 0.6, 18).fill({ color: neon[Math.floor(r() * neon.length)], alpha: 0.8 });
    x += w + r() * 30;
  }
  c.addChild(g);
  return c;
}

export function SceneView({ scene, startX, callbacks }: { scene: SceneDef; startX: number | null; callbacks: React.RefObject<SceneCallbacks> }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current!;
    const app = new Application();
    let disposed = false;
    let ready = false;
    let ro: ResizeObserver | null = null;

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
      const neon = ['#ff2bd6', '#22e4ff', '#ffb347', pal.accent];
      const W = scene.width;

      // --- layers
      const viewport = new Container();
      app.stage.addChild(viewport);
      const far = skyline(scene, pal.far, 0.55, W * 0.4 + 1920, scene.id + 'far', neon);
      const mid = skyline(scene, pal.mid, 0.42, W * 0.7 + 1920, scene.id + 'mid', neon);
      const world = new Container();
      world.sortableChildren = true;
      viewport.addChild(far, mid, world);

      const floor = new Graphics();
      floor.rect(-400, scene.walkable.y_min - 30, W + 800, VH - scene.walkable.y_min + 400).fill(pal.floor);
      // wet reflections
      const fr = rng(scene.id + 'floor');
      for (let i = 0; i < 40; i++) {
        floor
          .rect(fr() * W, scene.walkable.y_min + fr() * (VH - scene.walkable.y_min), 60 + fr() * 220, 3)
          .fill({ color: neon[Math.floor(fr() * neon.length)], alpha: 0.12 + fr() * 0.15 });
      }
      floor.rect(-400, scene.walkable.y_min - 34, W + 800, 4).fill({ color: pal.accent, alpha: 0.5 });
      floor.zIndex = 0;
      world.addChild(floor);

      // --- hover label
      const label = new Text({ text: '', style: { fontFamily: 'Space Grotesk, sans-serif', fontSize: 26, fill: '#ffffff', stroke: { color: '#05060c', width: 5 } } });
      label.anchor.set(0.5, 1);
      label.zIndex = 10000;
      label.visible = false;
      world.addChild(label);

      // --- player
      const juno = new Puppet(RIGS.juno);
      world.addChild(juno.root);
      const pos = { x: startX ?? scene.spawn.x, y: scene.spawn.y };
      let target: { x: number; y: number } | null = null;
      let onArrive: (() => void) | null = null;
      let facing = 1;

      const clampX = (x: number) => Math.max(scene.walkable.x_min, Math.min(scene.walkable.x_max, x));
      const clampY = (y: number) => Math.max(scene.walkable.y_min, Math.min(scene.walkable.y_max, y));
      const depth = (y: number) => 0.82 + 0.18 * ((y - scene.walkable.y_min) / (scene.walkable.y_max - scene.walkable.y_min));

      const walkTo = (x: number, y: number, then?: () => void) => {
        target = { x: clampX(x), y: clampY(y) };
        onArrive = then ?? null;
      };

      // --- hotspots and NPCs
      const npcs: { puppet: Puppet; id: string }[] = [];
      for (const h of scene.hotspots) {
        const node = new Container();
        node.eventMode = 'static';
        node.cursor = 'pointer';
        const g = new Graphics();
        if (h.kind === 'npc') {
          const rigId = h.rig ?? (RIGS[h.id] ? h.id : 'generic');
          const p = new Puppet(RIGS[rigId]);
          const s = BASE_SCALE * depth(h.y + h.h);
          p.root.scale.set(-s, s); // face left, towards the entrance
          p.root.position.set(h.x + h.w / 2, h.y + h.h - p.def.feet * s);
          node.addChild(p.root);
          npcs.push({ puppet: p, id: h.id });
          g.rect(h.x, h.y, h.w, h.h).fill({ color: 0xffffff, alpha: 0.001 });
        } else if (h.kind === 'exit') {
          // Doorway with a small chevron plaque pointing the way out; the name shows on hover.
          const left = h.x + h.w / 2 < W / 2;
          g.roundRect(h.x, h.y, h.w, h.h, 8).fill({ color: '#000000', alpha: 0.55 }).stroke({ width: 4, color: pal.accent, alpha: 0.7 });
          const px = h.x + h.w / 2;
          const py = h.y + 46;
          g.roundRect(px - 30, py - 22, 60, 44, 8).fill({ color: '#05070f', alpha: 0.9 }).stroke({ width: 2, color: pal.accent, alpha: 0.9 });
          const d = left ? -1 : 1;
          g.moveTo(px - 8 * d, py - 12).lineTo(px + 8 * d, py).lineTo(px - 8 * d, py + 12).stroke({ width: 5, color: pal.accent, cap: 'round', join: 'round' });
        } else {
          g.roundRect(h.x, h.y, h.w, h.h, 10).fill({ color: '#0a0e1f', alpha: 0.78 }).stroke({ width: 3, color: pal.accent, alpha: 0.45 });
          g.rect(h.x + 10, h.y + 10, h.w - 20, 6).fill({ color: pal.accent, alpha: 0.35 });
          // Placeholder prop label until the AI-generated art lands.
          const tag = new Text({ text: h.name.toUpperCase(), style: { fontFamily: 'JetBrains Mono, monospace', fontSize: 18, fill: pal.accent, letterSpacing: 2 } });
          tag.alpha = 0.55;
          tag.anchor.set(0.5);
          tag.position.set(h.x + h.w / 2, h.y + h.h / 2);
          if (tag.width > h.w - 16) tag.scale.set((h.w - 16) / tag.width);
          node.addChild(tag);
        }
        node.addChildAt(g, 0);
        node.zIndex = h.kind === 'npc' ? h.y + h.h : 1;
        node.on('pointerover', () => {
          label.text = h.name;
          label.position.set(h.x + h.w / 2, h.y - 10);
          label.visible = true;
          g.alpha = 1;
          g.tint = 0xdffcff;
        });
        node.on('pointerout', () => {
          label.visible = false;
          g.tint = 0xffffff;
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

      // --- input on empty space: walk there
      app.stage.eventMode = 'static';
      app.stage.hitArea = app.screen;
      app.stage.on('pointertap', (e: FederatedPointerEvent) => {
        callbacks.current?.onBackground();
        const p = world.toLocal(e.global);
        walkTo(p.x, p.y);
      });

      // --- rain (screen space)
      const rain = new Graphics();
      app.stage.addChild(rain);

      // --- edge arrows: shown while more of the scene lies off screen
      const edges = new Graphics();
      app.stage.addChild(edges);
      const drawEdge = (x: number, y: number, dir: number, alpha: number) => {
        edges.moveTo(x - 10 * dir, y - 18).lineTo(x + 6 * dir, y).lineTo(x - 10 * dir, y + 18).stroke({ width: 5, color: pal.accent, alpha, cap: 'round', join: 'round' });
      };
      let pulse = 0;
      const drops = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(), v: 0.9 + Math.random() * 0.8 }));

      // --- stage actors placed by cutscenes and stage effects
      const actors = new Map<string, Puppet>();
      const actorY = scene.walkable.y_min + (scene.walkable.y_max - scene.walkable.y_min) * 0.35;
      let camSmooth: number | null = null;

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
        juno.update(dt);
        const s = BASE_SCALE * depth(pos.y);
        juno.root.scale.set(s * facing, s);
        juno.root.position.set(pos.x, pos.y - juno.def.feet * s);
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
            puppet = new Puppet(RIGS[id] ?? RIGS.generic);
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
          puppet.root.zIndex = actorY;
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
        far.x = -camX * 0.2 - 200;
        mid.x = -camX * 0.5 - 200;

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
      if (ready) app.destroy(true, { children: true });
    };
    // Rebuild only when the scene changes; startX is read once on entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.id]);

  return <div className="scene-host" ref={host} />;
}
