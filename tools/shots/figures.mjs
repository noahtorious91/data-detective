// Contact sheet of the rigged figures: each character through a walk cycle, then idle and
// talking, drawn by the game's own FigurePuppet, for checking the rigs by eye.
//   npm run dev   (in another terminal)
//   node tools/shots/figures.mjs [out.png]
import puppeteer from 'puppeteer-core';

const OUT = process.argv[2] ?? 'shots/figures.png';
const IDS = (process.argv[3] ?? 'juno,mags,tully,wren,dex,regular,commuter').split(',');
const URL = process.env.SHOTS_URL ?? 'http://localhost:5173/';
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
await page.setViewport({ width: 1800, height: 1400 });
await page.goto(URL, { waitUntil: 'networkidle0' });
await page.evaluate(async (ids) => {
  // the same copy of Pixi the game's modules use (Vite rewrites 'pixi.js' to a versioned URL)
  const src = await (await fetch('/src/scene/figure.ts')).text();
  const PIXI = await import(/from\s+"([^"]*pixi__js[^"]*)"/.exec(src)[1]);
  const { FigurePuppet } = await import('/src/scene/figure.ts');
  const { RIGS } = await import('/src/scene/rig.ts');
  const g = window.__game;
  await g.getState().startCase('case-01-the-last-stop', true);
  const c = g.getState().caseBundle();
  document.body.innerHTML = '';
  const app = new PIXI.Application();
  await app.init({ width: 1800, height: 1400, background: '#c9ccd8', antialias: true });
  document.body.appendChild(app.canvas);
  const poses = [['walk', 0], ['walk', 0.8], ['walk', 1.6], ['walk', 2.4], ['walk', 3.2], ['walk', 4.0], ['idle', 0], ['talk', 0.6]];
  const cw = 1800 / poses.length;
  const ch = 1400 / ids.length;
  for (const [r, id] of ids.entries()) {
    const tex = await PIXI.Assets.load(c.artUrls[`characters/${id}/scene`]);
    for (const [k, [anim, at]] of poses.entries()) {
      const p = new FigurePuppet(tex, RIGS[id] ?? RIGS.generic, c.figureRigs[id]);
      p.anim = anim;
      p.time = 3 + at;
      p.phase = at;
      // settle into the pose (the rig eases between poses)
      for (let i = 0; i < 40; i++) {
        p.phase = at;
        p.update(0.05);
        p.phase = at;
      }
      p.anim === 'walk' && (p.phase = at);
      p.update(0);
      const s = (ch * 0.9) / 330; // a figure is about 330 rig units tall
      p.root.scale.set(s);
      p.root.position.set(cw * k + cw / 2, ch * r + ch * 0.97 - p.def.feet * s);
      app.stage.addChild(p.root);
    }
  }
  app.render();
}, IDS);
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: OUT });
console.log('saved', OUT);
await browser.close();
