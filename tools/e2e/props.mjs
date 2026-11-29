// Checks every object's drawing in a real browser.
//  1. Each prop in the catalog (cases/_world/props.yaml) is drawn at a typical size: it must
//     not be blank and must stay inside its box (a little glow, steam or paper allowed on top).
//     All of them are saved side by side to shots/props-sheet.png for a visual review.
//  2. In every scene, each placed object's drawing must match the box the scene file gives it.
//
//   npm run dev        (in another terminal)
//   npm run props
import puppeteer from 'puppeteer-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'yaml';

const URL = process.env.SHOTS_URL ?? 'http://localhost:5173/';
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'shots';
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const catalog = parse(readFileSync('cases/_world/props.yaml', 'utf8')).props;
const SIDE = 16; // allowed overhang left, right and bottom (outlines and glow)
const TOP = 48; // allowed overhang above (steam, papers on top, a hat on a rack)

let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures++;
  if (!ok) console.log(`FAIL  ${name}${detail ? `\n      ${detail}` : ''}`);
  return ok;
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 120000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(URL, { waitUntil: 'networkidle0' });
await wait(1200);
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Open case')).click());
await wait(1500);
await page.evaluate(() => {
  const g = window.__game;
  for (let i = 0; i < 30 && g.getState().cutscene; i++) g.getState().advanceCutscene();
  for (let i = 0; i < 30 && g.getState().dialogue; i++) {
    const s = g.getState();
    const n = s.caseBundle().dialogues[s.dialogue.id].nodes[s.dialogue.node];
    n.choices ? s.chooseOption(n.choices.length - 1) : s.advanceDialogue();
  }
});
await wait(500);

// ---- 1. every prop in the catalog
const sheet = await page.evaluate(async (catalog, SIDE, TOP) => {
  const app = globalThis.__PIXI_APP__;
  const { Container, Graphics, Text } = Object.getPrototypeOf(app.stage).constructor === undefined ? {} : {};
  const draw = window.__drawProp;
  const results = [];
  const sheet = new app.stage.constructor();
  const cell = 520;
  let i = 0;
  for (const [name, spec] of Object.entries(catalog)) {
    const w = Math.round((spec.w[0] + Math.min(spec.w[1], spec.w[0] * 2.2)) / 2);
    const h = Math.round((spec.h[0] + spec.h[1]) / 2);
    const node = draw(name, 0, 0, w, h, '#22e4ff', name === 'sign' ? 'SIGN' : undefined);
    const b = node.getLocalBounds();
    results.push({ name, w, h, b: { x: b.x, y: b.y, w: b.width, h: b.height } });
    const col = i % 6;
    const row = Math.floor(i / 6);
    const holder = new app.stage.constructor();
    holder.position.set(col * cell + 40, row * cell + 70);
    const scale = Math.min(1, 380 / Math.max(w, h));
    node.scale.set(scale);
    holder.addChild(node);
    sheet.addChild(holder);
    i++;
  }
  const bg = await app.renderer.extract.base64({ target: sheet, clearColor: '#0b1022' });
  return { results, image: bg };
}, catalog, SIDE, TOP);

for (const r of sheet.results) {
  const { name, w, h, b } = r;
  const inside = b.x >= -SIDE && b.y >= -TOP && b.x + b.w <= w + SIDE && b.y + b.h <= h + SIDE;
  check(`prop ${name} stays inside its box`, inside, `box 0,0 ${w}x${h}; drawing ${b.x.toFixed(0)},${b.y.toFixed(0)} ${b.w.toFixed(0)}x${b.h.toFixed(0)}`);
  const filled = (b.w * b.h) / (w * h);
  check(`prop ${name} isn't blank or tiny`, filled >= 0.3, `fills ${(filled * 100).toFixed(0)}% of its box`);
}
writeFileSync(`${OUT}/props-sheet.png`, Buffer.from(sheet.image.split(',')[1], 'base64'));
console.log(`${sheet.results.length} props drawn -> ${OUT}/props-sheet.png`);

// ---- 2. every placed object in every scene
const scenes = await page.evaluate(() => Object.keys(window.__game.getState().caseBundle().scenes));
let placedCount = 0;
for (const sid of scenes) {
  await page.evaluate((sid) => window.__game.getState().enterScene(sid), sid);
  await wait(1500);
  await page.evaluate(() => {
    const g = window.__game;
    for (let i = 0; i < 30 && g.getState().cutscene; i++) g.getState().advanceCutscene();
  });
  const objs = await page.evaluate(() =>
    (window.__SCENE_OBJECTS ?? []).map((o) => {
      const b = o.node.getLocalBounds();
      return { id: o.id, prop: o.prop, rect: o.rect, b: { x: b.x, y: b.y, w: b.width, h: b.height } };
    }),
  );
  placedCount += objs.length;
  for (const o of objs) {
    const [x, y, w, h] = o.rect;
    const ok = o.b.x >= x - SIDE && o.b.y >= y - TOP && o.b.x + o.b.w <= x + w + SIDE && o.b.y + o.b.h <= y + h + SIDE && o.b.w * o.b.h >= 0.3 * w * h;
    check(`${sid}: ${o.id} (${o.prop}) is drawn where the scene says`, ok, `box ${x},${y} ${w}x${h}; drawing ${o.b.x.toFixed(0)},${o.b.y.toFixed(0)} ${o.b.w.toFixed(0)}x${o.b.h.toFixed(0)}`);
  }
}
console.log(`${placedCount} placed objects checked in ${scenes.length} scenes`);
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failures ? `\n${failures} problems` : '\nall objects OK');
process.exit(failures ? 1 : 0);
