// TEMPORARY: prints small pictures to the log
import { webkit, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
const site = process.argv[2], kind = process.argv[3];
const srv = spawn('python3', ['-m', 'http.server', '8123', '--bind', '127.0.0.1'], { cwd: site, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1500));
const b = await webkit.launch();
const open = async (o = {}) => {
  const c = await b.newContext({ ...devices['iPhone 14'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, ...o });
  const p = await c.newPage();
  await p.route(u => u.hostname !== '127.0.0.1' && /^http/.test(u.protocol), r => /qr-code-styling/.test(r.request().url())
    ? r.fulfill({ contentType: 'text/javascript', body: readFileSync('tests/node_modules/qr-code-styling/lib/qr-code-styling.js', 'utf8') })
    : r.fulfill({ contentType: 'text/css', body: '' }));
  await p.goto('http://127.0.0.1:8123/');
  return p;
};
const shot = async (p, n) => { await p.waitForTimeout(1200); const j = await p.screenshot({ type: 'jpeg', quality: 45 }); const s = j.toString('base64'); for (let i = 0; i < s.length; i += 4000) console.log(`SHOT ${n} ${s.slice(i, i + 4000)}`); };
const kinds = {
  async golf() { const p = await open(); await p.click('#b-new'); await p.click('#b-start'); await p.click('#b-next'); await p.click('.tier'); await p.click('#b-menu'); await p.click('#b-menuquit'); await p.click('#b-new'); await shot(p, 'ask'); },
  async nba() { const p = await open(); await p.click('#tab-teams'); await shot(p, 'teams'); await p.evaluate(() => { pools.players = [PLAYER_DATA.find(x => x.n.startsWith('Shai'))]; startRound('players'); for (const c of 'shaigleou') handleGuess(c); }); await p.evaluate(() => document.querySelector('.court-row').scrollIntoView({ block: 'center' })); await shot(p, 'shai'); },
  async qr() { const p = await open(); await shot(p, 'empty'); await p.fill('#f-link-url', 'example.com'); await p.evaluate(() => scrollTo(0, 0)); await shot(p, 'link'); await p.evaluate(() => document.querySelector('#style-card').scrollIntoView()); await shot(p, 'style'); await p.evaluate(() => { document.getElementById('share-btn').hidden = false; document.querySelector('.export-card').scrollIntoView(); }); await shot(p, 'export');
    await p.evaluate(() => { state.tab = 'wifi'; state.fields.wifi.ssid = 'Cafe'; state.passLeftOut = true; syncUIFromState(); scrollTo(0, 0); }); await shot(p, 'wifi'); },
};
await kinds[kind]();
await b.close(); srv.kill();
