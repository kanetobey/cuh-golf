// The game at iPhone size in Safari's engine (WebKit) and in Chromium. It is
// served from this machine, and every outside request is answered here instead
// of going out, so no test reaches the live site, Google Fonts or the crash log.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit, chromium, devices } from 'playwright';

// SITE points the tests at another copy of the game, to see them fail on an old one.
const ROOT = resolve(process.env.SITE || fileURLToPath(new URL('..', import.meta.url)));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const PHONE = { ...devices['iPhone 14'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 };
const SAVE = 'cuhgolf.round.v2';

let server, url;
before(async () => {
  server = createServer(async (req, res) => {
    const path = normalize(new URL(req.url, 'http://x').pathname);
    try {
      const body = await readFile(join(ROOT, path === '/' ? 'index.html' : path));
      res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'text/html' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${server.address().port}/`;
});
after(() => server.close());

for (const [name, engine] of Object.entries({ webkit, chromium })) {
  test(name, async t => {
    const browser = await engine.launch();
    const open = async () => {
      const ctx = await browser.newContext(PHONE);
      const page = await ctx.newPage();
      page.setDefaultTimeout(30_000);   // WebKit can be slow to start
      page.problems = [];
      page.on('pageerror', e => page.problems.push(e.message));
      page.on('console', m => { if (m.type() === 'error') page.problems.push(m.text()); });
      await page.route(u => u.origin !== new URL(url).origin, r => {
        if (/murder-cycle/.test(r.request().url())) page.problems.push('asked for the crash log');
        return r.fulfill({ status: 200, contentType: 'text/css', body: '' });
      });
      await page.goto(url);
      return page;
    };
    const saved = page => page.evaluate(k => localStorage.getItem(k), SAVE);
    const fits = async (page, where) => {
      const wide = await page.evaluate(() => document.scrollingElement.scrollWidth);
      assert.ok(wide <= 390, `${where} is ${wide}px wide on a 390px phone`);
    };
    // A round left in the middle of hole 1, the way a player leaves one.
    const leaveARound = async page => {
      await page.click('#b-new');
      await page.click('#b-start');
      await page.click('#b-next');
      await page.click('.tier');
      await page.click('#b-menu');
      await page.click('#b-menuquit');
      await page.waitForSelector('#b-continue');
      return saved(page);
    };

    await t.test('loads, fits the screen and plays a shot', async () => {
      const page = await open();
      await fits(page, 'the title');
      await page.click('#b-new');
      await page.waitForSelector('#b-start');
      await fits(page, 'setup');
      await page.click('#b-start');
      await page.click('#b-next');
      await page.click('.tier');
      await page.click('#b-roll');
      await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).lie.some(l => l.strokes > 0), SAVE);
      await fits(page, 'the course');
      assert.deepEqual(page.problems, []);
    });

    await t.test('New Round asks before it replaces a saved round', async () => {
      const page = await open();
      const round = await leaveARound(page);
      await page.click('#b-new');
      await page.waitForSelector('#o-new');
      assert.match(await page.textContent('#on-text'), /hole 1\b/);
      await fits(page, 'the question');
      for (const id of ['#b-newkeep', '#b-newgo']) {
        const box = await page.locator(id).boundingBox();
        assert.ok(box.height >= 44 && box.width >= 44, `${id} is ${box.width} by ${box.height}`);
      }
      await page.click('#b-newkeep');
      assert.ok(await page.isHidden('#o-new') && await page.isVisible('#s-title'));
      assert.equal(await saved(page), round);
      await page.click('#b-continue');
      await page.waitForSelector('#s-play');
      assert.deepEqual(page.problems, []);
    });

    await t.test('saying yes opens setup, and only Tee Off replaces the round', async () => {
      const page = await open();
      const round = await leaveARound(page);
      await page.click('#b-new');
      await page.click('#b-newgo');
      await page.waitForSelector('#s-setup');
      assert.equal(await saved(page), round);
      await page.click('#b-start');
      await page.waitForSelector('#s-play');
      assert.equal(JSON.parse(await saved(page)).phase, 'start');
      assert.deepEqual(page.problems, []);
    });

    await t.test('a finished round is not asked about', async () => {
      const page = await open();
      await leaveARound(page);
      await page.evaluate(k => localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), phase: 'final' })), SAVE);
      await page.reload();
      await page.click('#b-new');
      await page.waitForSelector('#s-setup');
    });

    await browser.close();
  });
}
