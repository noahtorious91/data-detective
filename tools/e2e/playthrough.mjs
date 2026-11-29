// End-to-end check of Case 1 through the real UI: every command is typed into the terminal
// and every query is run with the workbench's Run button. For each step it checks that the
// right output appears and that exactly the right objective is checked off (with the green
// confirmation line), and that wrong attempts check nothing off.
//
//   npm run dev        (in another terminal)
//   npm run e2e
import puppeteer from 'puppeteer-core';

const URL = process.env.SHOTS_URL ?? 'http://localhost:5173/';
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 120000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));

const G = (fn, ...a) => page.evaluate(fn, ...a);
const done = () => G(() => window.__game.getState().save.current?.done ?? []);
const results = [];
let failures = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n      ${detail}`}`);
};

/** All text in the terminal buffer (not just the visible rows). */
const termText = () =>
  G(() => {
    const t = window.__term;
    const b = t.buffer.active;
    const out = [];
    for (let i = 0; i < b.length; i++) out.push(b.getLine(i)?.translateToString(true) ?? '');
    return out.join('\n');
  });

const openTerminal = async () => {
  await G(() => window.__game.getState().setDeck(true, 'terminal'));
  await wait(450);
  await G(() => {
    document.querySelector('.deck-tour button')?.click();
    document.querySelector('.xterm-helper-textarea')?.focus();
  });
};

/** Type a command into the real terminal; wait for the prompt; return what it printed. */
async function type(cmd) {
  await openTerminal();
  const before = await termText();
  await page.keyboard.type(cmd, { delay: 2 });
  await page.keyboard.press('Enter');
  for (let i = 0; i < 100; i++) {
    await wait(60);
    const now = await termText();
    const tail = now.trimEnd().split('\n').pop() ?? '';
    if (now.length > before.length && /(\$|passcode:)\s*$/.test(tail) && !now.trimEnd().endsWith(cmd)) break;
  }
  const after = await termText();
  const start = after.lastIndexOf(cmd);
  return after.slice(start + cmd.length).replace(/\n[^\n]*(\$|passcode:)\s*$/, '').trim();
}

/** Run a query with the workbench's Run button; return the results panel text and solved titles. */
async function workbench(sql) {
  await G((q) => {
    const s = window.__game.getState();
    s.setWorkbenchSql(q);
    s.setDeck(true, 'sql');
  }, sql);
  await page.waitForSelector('.wb-bar button', { timeout: 30000 });
  await wait(300);
  await page.click('.wb-bar button');
  for (let i = 0; i < 80; i++) {
    await wait(80);
    const busy = await G(() => document.querySelector('.wb-bar button')?.textContent?.includes('Running'));
    if (!busy) break;
  }
  await wait(150);
  return G(() => ({
    results: document.querySelector('.wb-results')?.innerText ?? '',
    passed: [...document.querySelectorAll('.wb-bar .pass')].map((e) => e.textContent.trim()),
  }));
}

/**
 * One step: run it, check the output contains every `expect` string, and that the set of
 * newly completed objectives is exactly `completes`.
 */
async function step(label, run, expect, completes = []) {
  const doneBefore = new Set(await done());
  const out = await run();
  const text = typeof out === 'string' ? out : `${out.results}\n${out.passed.join('\n')}`;
  const newly = (await done()).filter((id) => !doneBefore.has(id));
  const missing = expect.filter((e) => !text.includes(e));
  check(`${label}: output`, missing.length === 0, `missing ${JSON.stringify(missing)} in:\n${text.slice(0, 600)}`);
  const want = [...completes].sort().join(',');
  const got = [...newly].sort().join(',');
  check(`${label}: objectives ${completes.length ? completes.join(', ') : '(none)'}`, want === got, `expected [${want}] got [${got}]`);
  if (completes.length && typeof out === 'string') {
    const titles = await G((ids) => window.__game.getState().caseBundle().objectives.filter((o) => ids.includes(o.id)).map((o) => o.title), completes);
    const shown = titles.every((t) => text.includes(`✔ Objective complete: ${t}`));
    check(`${label}: terminal confirms it`, shown, `expected a ✔ line for ${titles.join(', ')}`);
  }
  if (completes.length && typeof out !== 'string') {
    check(`${label}: workbench confirms it`, out.passed.length > 0, 'no ✔ in the workbench bar');
  }
}

// Story beats are driven through the store (the scenes are covered by `npm run shots`).
const story = (fn, ...a) => G(fn, ...a);
const finishDialogue = (prefer = '') =>
  G((prefer) => {
    const g = window.__game;
    for (let n = 0; g.getState().dialogue && n < 30; n++) {
      const s = g.getState();
      const node = s.caseBundle().dialogues[s.dialogue.id].nodes[s.dialogue.node];
      if (node.choices?.length) {
        const i = node.choices.findIndex((c) => prefer && c.text.includes(prefer));
        s.chooseOption(i >= 0 ? i : 0);
      } else s.advanceDialogue();
    }
    while (g.getState().captions.length) g.getState().dismissCaption();
  }, prefer);
const hotspot = (scene, id, verb) => G((scene, id, verb) => { const s = window.__game.getState(); s.interact(s.caseBundle().scenes[scene].hotspots.find((h) => h.id === id), verb); }, scene, id, verb);
const enter = (scene) => G((scene) => window.__game.getState().enterScene(scene), scene);
const cutsceneOff = () => G(() => { const g = window.__game; for (let i = 0; i < 30 && g.getState().cutscene; i++) g.getState().advanceCutscene(); });

await page.goto(URL, { waitUntil: 'networkidle0' });
await wait(1200);
await G(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Open case')).click());
await wait(1500);
await cutsceneOff();
await finishDialogue('take the case');
await hotspot('office', 'desk', 'pickup');

// --- the terminal tutorial
await step('ls', () => type('ls'), ['data/', 'notes/'], ['t_ls']);
await step('cat from the wrong folder', () => type('cat welcome.txt'), ['no such file here', 'another folder'], []);
await step('cd notes', () => type('cd notes'), [], ['t_cd']);
await step('pwd', () => type('pwd'), ['/home/juno/notes'], []);
await step('cat welcome.txt', () => type('cat welcome.txt'), ['DECK OS 0.9', 'Every case leaves a trail'], ['t_cat']);
await step('cat badge_photo.txt', () => type('cat badge_photo.txt'), ['Wren Sato', 'C-1182'], ['t_badge']);
await step('cd ..', () => type('cd ..'), [], []);

// --- the depot
await enter('depot');
await hotspot('depot', 'mags', 'talk');
await finishDialogue('on it');
await step('scan at the depot', () => type('scan'), ['dispatch-01'], []);
await step('download before connecting', () => type('download deliveries.csv'), ['connect to a machine first'], []);
await step('connect dispatch-01', () => type('connect dispatch-01'), ['Connected', 'COURIER ROW DISPATCH'], []);
await step('ls on dispatch-01', () => type('ls'), ['deliveries.csv', 'couriers.csv'], []);
await step('download deliveries.csv', () => type('download deliveries.csv'), ['Saved to ~/data/deliveries.csv', 'Table deliveries is ready'], []);
await step('download couriers.csv', () => type('download couriers.csv'), ['Saved to ~/data/couriers.csv'], ['dl_dispatch']);
await step('exit', () => type('exit'), ['Back on the deck'], []);
await step('a typo in SQL', () => type('sql SELEC * FROM deliveries'), ['typo near'], []);
await step('preview (terminal)', () => type('sql SELECT * FROM deliveries LIMIT 10'), ['delivery_id', '10 rows'], ['q_preview']);
await step("someone else's deliveries", () => workbench("SELECT * FROM deliveries WHERE courier_id = 'C-0457'"), ['C-0457'], []);
await step("Wren's deliveries (workbench)", () => workbench("SELECT * FROM deliveries WHERE courier_id = 'C-1182'"), ['23 rows', 'C-1182'], ['q_wren_deliveries']);
await step('her last run, unsorted', () => workbench("SELECT * FROM deliveries WHERE courier_id = 'C-1182' LIMIT 1"), ['1 row'], []);
await step('her last run', () => workbench("SELECT delivery_id, dropoff_time, recipient FROM deliveries WHERE courier_id = 'C-1182' ORDER BY dropoff_time DESC LIMIT 1"), ['D-10866', '2026-11-24 23:38:00', 'NULL'], ['q_last_delivery']);
await hotspot('depot', 'dex', 'talk');
await finishDialogue('come back');
await step("Dex's botched drop", () => type("sql SELECT delivery_id FROM deliveries WHERE courier_id = 'C-0457' AND recipient = 'Kessler Optics'"), ['D-10946', '1 row'], ['side_dex']);
await hotspot('depot', 'wren_desk', 'pickup');

// --- lockers
await enter('lockers');
await G(() => { const s = window.__game.getState(); s.selectItem('locker_key'); s.useSelectedItemOn(s.caseBundle().scenes.lockers.hotspots.find((h) => h.id === 'locker_14')); });
await step('cards ending 7731', () => workbench("SELECT courier_id, transit_card_id, status FROM couriers WHERE transit_card_id LIKE '%7731'"), ['C-1182', 'C-0219', '2 rows'], ['q_card_like']);
await step('the active card', () => type("sql SELECT transit_card_id FROM couriers WHERE transit_card_id LIKE '%7731' AND status = 'active'"), ['TC-40027731', '1 row'], ['q_card_active']);
await step('the card note was written', () => type('cat notes/wren_card.txt'), ['TC-40027731'], []);

// --- station
await enter('station');
await hotspot('station', 'p7', 'talk');
await finishDialogue('count');
await step('scan at the station', () => type('scan'), ['maint-panel', 'kiosk-04', 'locked'], []);
await type('connect maint-panel');
await step('download kiosk_status.csv', () => type('download kiosk_status.csv'), ['Saved to ~/data/kiosk_status.csv'], ['dl_kiosk_status']);
await type('exit');
await step('count everything (wrong)', () => type('sql SELECT COUNT(*) FROM kiosk_status'), ['40'], []);
await step('count the broken ones', () => type("sql SELECT COUNT(*) AS broken FROM kiosk_status WHERE status = 'broken'"), ['broken', '7'], ['q_broken_count']);
await hotspot('station', 'p7', 'talk');
await finishDialogue();
await step('first broken, without the filter (trap)', () => workbench('SELECT turnstile_id FROM kiosk_status ORDER BY reported_at LIMIT 1'), ['1 row'], []);
await step('first broken', () => workbench("SELECT turnstile_id, reported_at FROM kiosk_status WHERE status = 'broken' ORDER BY reported_at LIMIT 1"), ['TS-23'], ['q_first_broken']);
await step('connect kiosk-04', () => type('connect kiosk-04'), ['wants a maintenance passcode'], []);
await step('wrong passcode', () => type('0000'), ['ACCESS DENIED'], []);
await type('connect kiosk-04');
await step('right passcode', () => type('P7-0451'), ['ACCESS GRANTED'], []);
await step('download transit_taps.csv', () => type('download transit_taps.csv'), ['Saved to ~/data/transit_taps.csv'], ['dl_taps']);
await type('exit');
await step("Wren's taps", () => workbench("SELECT * FROM transit_taps WHERE card_id = 'TC-40027731'"), ['18 rows'], ['q_wren_taps']);
await step('the retired card (trap)', () => workbench("SELECT * FROM transit_taps WHERE card_id = 'TC-19287731' ORDER BY tap_time DESC LIMIT 1"), ['ST-12'], []);
await step('her last tap', () => type("sql SELECT station_code, tap_time FROM transit_taps WHERE card_id = 'TC-40027731' ORDER BY tap_time DESC LIMIT 1"), ['ST-09', '2026-11-24 23:47:00'], ['q_last_tap']);

// --- noodle bar
await enter('noodle_bar');
await hotspot('noodle_bar', 'tully', 'talk');
await finishDialogue('want for it');
await type('connect tully-register');
await type('download orders.csv');
await type('exit');
await step('best seller (all dishes, sorted)', () => workbench('SELECT dish, COUNT(*) AS n FROM orders GROUP BY dish ORDER BY n DESC'), ['Midnight Tonkotsu', '89'], ['side_tully_orders']);
await step('scan for the chip', () => type('scan'), ['chip-dd'], []);
await type('connect chip-dd');
await step('download stations.csv', () => type('download stations.csv'), ['Saved to ~/data/stations.csv'], ['dl_stations']);
await type('exit');
await step('what is ST-09', () => type("sql SELECT name, district FROM stations WHERE station_code = 'ST-09'"), ['Dockside Terminal', 'Dockside'], ['q_st09']);
await step('the pattern', () => workbench("SELECT station_code, COUNT(*) AS taps FROM transit_taps WHERE card_id = 'TC-40027731' GROUP BY station_code ORDER BY taps DESC"), ['ST-09', '5', '7 rows'], ['q_pattern']);
await step('distinct stations', () => type("sql SELECT DISTINCT station_code FROM transit_taps WHERE card_id = 'TC-40027731'"), ['7 rows'], ['q_distinct']);

// --- warehouse and the finale
await enter('warehouse');
await cutsceneOff();
await hotspot('warehouse', 'pallet', 'pickup');
await step('scan the USB drive', () => type('scan'), ['usb-drive'], []);
await type('connect usb-drive');
await step('download drop_log.csv', () => type('download drop_log.csv'), ['Saved to ~/data/drop_log.csv'], ['dl_drop_log']);
await type('exit');
await step('the drop before her tap (wrong)', () => workbench("SELECT * FROM drop_log WHERE drop_time < TIMESTAMP '2026-11-24 23:47:00' ORDER BY drop_time DESC LIMIT 1"), ['K. Marlow'], []);
await step('the drop after her tap', () => workbench("SELECT drop_id, recipient, location, drop_time FROM drop_log WHERE drop_time >= TIMESTAMP '2026-11-24 23:47:00' ORDER BY drop_time LIMIT 1"), ['DR-339', 'H. Vale, Halcyon', 'Pier 4, Bay 9'], ['q_final_drop']);

const wrong = await G(() => window.__game.getState().submitDeduction(['K. Marlow', 'Pier 4, Bay 9', '2026-11-24 23:52']));
check('a wrong accusation is rejected', wrong === false);
const right = await G(() => window.__game.getState().submitDeduction(['H. Vale, Halcyon', 'Pier 4, Bay 9', '2026-11-24 23:52']));
check('the right accusation closes the case', right === true);
await cutsceneOff();
await wait(300);
const end = await G(() => {
  const s = window.__game.getState();
  return { screen: s.screen, done: s.save.current.done.length, total: s.caseBundle().objectives.length };
});
check(`all objectives complete (${end.done}/${end.total})`, end.done === end.total);
check('case closed screen', end.screen === 'complete');
check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));

await browser.close();
console.log(`\n${results.length - failures}/${results.length} checks passed`);
process.exit(failures ? 1 : 0);
