// Visual review harness: plays through every major screen of the running dev build and
// saves a screenshot of each, so visual changes can be reviewed side by side.
//
//   npm run dev            (in another terminal)
//   npm run shots          -> shots/*.png
//
// Uses your installed Chrome (set CHROME_PATH if it isn't in the default macOS location)
// and the dev-only window.__game store handle.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const OUT = process.argv[2] ?? 'shots';
const URL = process.env.SHOTS_URL ?? 'http://localhost:5173/';
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  protocolTimeout: 30000,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run'],
  userDataDir: undefined,
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text(), m.location()?.url));

const shot = async (name) => {
  await wait(400);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
};
const G = (fn, ...args) => page.evaluate(fn, ...args);
// Play out the open conversation, picking the choice containing `prefer` when offered.
const finishDialogue = (prefer = '') =>
  G((prefer) => {
    const g = window.__game;
    for (let n = 0; g.getState().dialogue && n < 30; n++) {
      const s = g.getState();
      const node = s.caseBundle().dialogues[s.dialogue.id].nodes[s.dialogue.node];
      if (node.choices?.length) {
        const i = node.choices.findIndex((c) => prefer && c.text.includes(prefer));
        s.chooseOption(i >= 0 ? i : node.choices.length - 1);
      } else s.advanceDialogue();
    }
    while (g.getState().captions.length) g.getState().dismissCaption();
  }, prefer);
const clickText = (sel, text) => G((sel, text) => [...document.querySelectorAll(sel)].find((b) => b.textContent.includes(text))?.click(), sel, text);

await page.goto(URL, { waitUntil: 'networkidle0' });
await wait(1500);
await shot('01-case-select');

await clickText('button', 'Open case');
await wait(2600);
await shot('02-intro-cutscene');
// Jump to Mags's first line and let her finish walking in.
await G(() => { const g = window.__game; for (let i = 0; i < 10 && g.getState().cutscene && g.getState().cutscene.index < 5; i++) g.getState().advanceCutscene(); });
await wait(3500);
await shot('03-cutscene-mags-enters');
await G(() => { const g = window.__game; for (let i = 0; i < 20 && g.getState().cutscene; i++) g.getState().advanceCutscene(); });
await wait(2500);
await shot('04-office-dialogue-choices');
await clickText('.choices button', "Tell me about Wren");
await wait(400);
await shot('05-dialogue-line');
await page.click('.dialogue'); // finish typing the line
await wait(200);
await page.click('.dialogue'); // continue back to the choices
await wait(300);
await finishDialogue('take the case');
await wait(2500); // Mags walks out
await wait(300);
await shot('06-office-caption-toasts');
await G(() => { while (window.__game.getState().captions.length) window.__game.getState().dismissCaption(); });

// Click the desk on the canvas: desk is x 760..1080, y 640..810 in a 1080-high world.
const deskPoint = await G(() => {
  const c = document.querySelector('canvas').getBoundingClientRect();
  const scale = c.height / 1080; const viewW = c.width / scale; const W = 1920;
  const camX = W <= viewW ? (W - viewW) / 2 : 0;
  return { x: c.left + (920 - camX) * scale, y: c.top + 720 * scale };
});
await page.mouse.move(deskPoint.x, deskPoint.y);
await wait(300);
await shot('07-office-hover');
await page.keyboard.press('l');
await wait(300);
await shot('07b-look-around');
await page.keyboard.press('Escape');
await wait(200);
await page.mouse.click(deskPoint.x, deskPoint.y);
await wait(2500);
await shot('08-verb-menu');
await clickText('.verb-menu button', 'Pick up');
await wait(600);
await shot('09-picked-up-deck');
await G(() => { while (window.__game.getState().captions.length) window.__game.getState().dismissCaption(); });

// Real typing into the terminal.
await page.click('.hud-deck');
await wait(900);
await shot('09b-deck-tour');
await G(() => [...document.querySelectorAll('.deck-tour button')].find((b) => b.textContent.includes('Got it'))?.click());
await wait(200);
const focused = await G(() => document.activeElement?.classList.contains('xterm-helper-textarea'));
if (!focused) console.log('WARNING: terminal did not take focus after opening the deck');
await page.keyboard.type('he', { delay: 5 });
await page.keyboard.press('Tab');
await page.keyboard.press('Enter');
await wait(250);
for (const cmd of ['ls', 'cd notes', 'cat wel']) {
  await page.keyboard.type(cmd, { delay: 5 });
  if (cmd.endsWith('wel')) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await wait(250);
}
await shot('10-terminal');

// Map
await G(() => { const s = window.__game.getState(); s.setDeck(false); s.goToMap(); });
await wait(600);
await shot('11-map');

// Depot + Mags dialogue
await G(() => window.__game.getState().travelTo('depot'));
await wait(700);
await shot('11b-travel');
await wait(1500);
await shot('12-depot');
await G(() => { const s = window.__game.getState(); s.interact(s.caseBundle().scenes.depot.hotspots.find((h) => h.id === 'mags'), 'talk'); });
await wait(600);
await shot('13-depot-mags-dialogue');
await G(() => { const g = window.__game; let n = 0; while (g.getState().dialogue && n++ < 10) { const s = g.getState(); const node = s.caseBundle().dialogues[s.dialogue.id].nodes[s.dialogue.node]; node.choices ? s.chooseOption(node.choices.length - 1) : s.advanceDialogue(); } while (g.getState().captions.length) g.getState().dismissCaption(); });

// Download data through the terminal, then the workbench
await G(() => window.__game.getState().setDeck(true, 'terminal'));
await wait(800);
for (const cmd of ['scan', 'connect dispatch-01', 'ls', 'download deliveries.csv', 'download couriers.csv', 'exit', "sql SELECT courier_id, name, status FROM couriers LIMIT 5"]) {
  await page.keyboard.type(cmd, { delay: 3 });
  await page.keyboard.press('Enter');
  await wait(cmd.startsWith('sql') || cmd.startsWith('download') ? 1500 : 300);
}
await shot('14-terminal-download-sql');
await G(() => { const s = window.__game.getState(); s.setWorkbenchSql("SELECT *\nFROM deliveries\nWHERE courier_id = 'C-1182'\nORDER BY dropoff_time DESC;"); s.setDeck(true, 'sql'); });
await wait(2500);
await clickText('.wb-bar button', 'Run');
await wait(1500);
await shot('15-workbench');
await G(() => window.__game.getState().setWorkbenchSql('SELECT nope FROM deliveries'));
await wait(300);
await clickText('.wb-bar button', 'Run');
await wait(800);
await shot('16-workbench-error');

// Side menus
await G(() => window.__game.getState().setDeck(false));
await G(() => window.__game.getState().run([{ give_item: 'locker_key' }, { give_item: 'card_stub' }, { give_item: 'passcode' }]));
await wait(300);
await shot('17-objectives-menu-with-badge');
await clickText('.menu-tabs button', 'Inventory');
await wait(300);
await shot('18-inventory-menu');
await clickText('.menu-tabs button', 'Case');
await wait(300);
await shot('19-case-menu');
await clickText('.menu-tabs button', 'Skills');
await wait(300);
await shot('19b-skills-tab');
await G(() => window.__game.getState().openTutorial('sql.group_by'));
await wait(400);
await shot('19c-tutorial');
await G(() => window.__game.getState().openTutorial('trees'));
await wait(400);
await clickText('.tree-browser .tree-tabs button', 'Data modeling');
await wait(300);
await shot('19d-tree-browser');
await G(() => window.__game.getState().openTutorial(null));

// Station, collapsed rail, P-7
await G(() => { const s = window.__game.getState(); s.run([{ unlock_location: 'station' }]); s.enterScene('station'); });
await wait(1200);
await page.click('.collapse-btn');
await wait(800);
await G(() => { while (window.__game.getState().captions.length) window.__game.getState().dismissCaption(); });
await shot('20-station-collapsed');
await G(() => { const s = window.__game.getState(); s.interact(s.caseBundle().scenes.station.hotspots.find((h) => h.id === 'p7'), 'talk'); });
await wait(600);
await shot('21-p7-dialogue');
await G(() => { const g = window.__game; let n = 0; while (g.getState().dialogue && n++ < 10) { const s = g.getState(); const node = s.caseBundle().dialogues[s.dialogue.id].nodes[s.dialogue.node]; node.choices ? s.chooseOption(0) : s.advanceDialogue(); } });

// Other scenes
for (const [id, name] of [['lockers', '22-lockers'], ['noodle_bar', '23-noodle-bar'], ['warehouse', '24-warehouse']]) {
  await G((id) => window.__game.getState().enterScene(id), id);
  await wait(1200);
  await G(() => { const g = window.__game; while (g.getState().cutscene) g.getState().advanceCutscene(); while (g.getState().captions.length) g.getState().dismissCaption(); });
  await wait(300);
  await shot(name);
}

// Evidence board + deduction
await page.click('.rail-toggle');
await G(() => {
  const s = window.__game.getState();
  s.run(['wren_last_delivery', 'card_stub_7731', 'wren_card', 'last_tap_st09', 'dockside_pattern', 'halcyon_private_runs', 'halcyon_crates', 'vale_drop'].map((c) => ({ add_clue_to_board: c })));
  s.run([{ start_objective: 'deduction_final' }]);
  s.setBoard(true);
});
await wait(800);
await shot('25-evidence-board');
await G(() => { const q = [...document.querySelectorAll('.chip-answer')]; q.find((b) => b.textContent === 'H. Vale, Halcyon')?.click(); q.find((b) => b.textContent === 'Pier 4, Bay 9')?.click(); });
await wait(200);
await page.evaluate(() => document.querySelector('.deduction')?.scrollIntoView());
await wait(200);
await shot('25b-accusation');

// Hint caption
await G(() => { const g = window.__game; g.getState().setBoard(false); while (g.getState().captions.length) g.getState().dismissCaption(); g.getState().run([{ start_objective: 'q_last_tap' }]); while (g.getState().captions.length) g.getState().dismissCaption(); g.getState().hint(); g.getState().dismissCaption(); g.getState().hint(); });
await wait(400);
await shot('26-hint-caption');

// Settings
await G(() => window.__game.getState().setSettingsOpen(true));
await wait(400);
await shot('26b-settings');
await G(() => window.__game.getState().setSettingsOpen(false));

// Complete screen
await G(() => { const s = window.__game.getState(); s.run([{ complete_case: true }]); });
await wait(800);
await shot('27-case-complete');

// Narrow (phone) layout
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
await G(() => { const s = window.__game.getState(); s.quitToSelect(); });
await wait(600);
await shot('28-mobile-case-select');
await clickText('button', 'Replay');
await wait(1500);
await G(() => { const g = window.__game; while (g.getState().cutscene) g.getState().advanceCutscene(); g.getState().chooseOption(3); while (g.getState().dialogue) g.getState().advanceDialogue(); while (g.getState().captions.length) g.getState().dismissCaption(); });
await wait(800);
await shot('29-mobile-office');

await browser.close();
