// Whole-scene captures for art review: every scene at its full width, UI hidden.
//   npm run dev   (in another terminal)
//   node tools/shots/scenes.mjs [outdir]
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const OUT = process.argv[2] ?? 'shots/scenes';
const URL = process.env.SHOTS_URL ?? 'http://localhost:5173/';
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(URL, { waitUntil: 'networkidle0' });
await page.evaluate(() => window.__game.getState().startCase('case-01-the-last-stop', true));
await wait(800);
const only = process.argv[3];
for (const id of ['office', 'depot', 'station', 'lockers', 'noodle_bar', 'warehouse']) {
  if (only && id !== only) continue;
  const width = await page.evaluate((id) => {
    const g = window.__game;
    g.getState().enterScene(id);
    for (let i = 0; i < 40 && g.getState().cutscene; i++) g.getState().advanceCutscene();
    g.setState({ dialogue: null, captions: [], stage: { actors: {}, camera: null } });
    return g.getState().caseBundle().scenes[id].width;
  }, id);
  // Show the whole scene: the camera fits height, so a viewport as wide as the scene shows all of it.
  await page.setViewport({ width: Math.round(width / 2), height: 540, deviceScaleFactor: 2 });
  await page.addStyleTag({ content: 'body *:not(.scene-host):not(.scene-host *):not(:has(.scene-host)){visibility:hidden!important} .scene-host{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:99999;visibility:visible!important}' });
  await wait(2500);
  await page.screenshot({ path: `${OUT}/${id}.png` });
  console.log('shot', id);
}
await browser.close();
