// Tea → Worker wages (e2e-sample-9): each worker's days, kg, rate, wages, paid and still owed
// for a period, the totals, field work as group work, and opening a worker.
// Runs against a REACT_APP_DEMO=1 build served on 4173.
const { chromium } = require('playwright');
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); console.log('ok  ', m); };
const n = (s) => Number(String(s).replace(/[₹,\s]/g, ''));
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const text = () => page.locator('.v2-main').innerText();
  await page.goto('http://localhost:4173/#/tea/wages'); await page.waitForSelector('.v2-h');
  assert(/Worker wages/.test(await page.locator('.v2-h').innerText()) && await page.getByRole('tab', { name: 'Worker wages' }).getAttribute('aria-selected') === 'true', 'Tea → Worker wages opens');
  await page.getByRole('button', { name: 'This year' }).click(); await page.waitForTimeout(300);
  const card = page.locator('.v2-card', { hasText: /Each worker/i });
  const rows = card.locator('tbody tr:not(.tot)');
  const count = await rows.count();
  assert(count === 3, `one row per worker (${count})`);
  let earned = 0; let paid = 0; let owed = 0;
  for (let i = 0; i < count; i++) {
    const c = await rows.nth(i).locator('td').allInnerTexts();
    const e = n(c[6]); const p = n(c[7]); const o = c[8].trim() === '—' ? 0 : n(c[8]);
    assert(/Harvest, by the kg/.test(c[0]) && /^₹6 × [\d.]+ kg \(\d+ days?\) = ₹[\d,]+$/.test(c[3].trim()) && n(c[3].split('=')[1]) === n(c[4]) && Math.abs(p + o - e) <= 1, `${c[0].split('\n')[0]}: ${c[1]} days, ${c[2]} kg at ${c[3]}, earned ${c[6]} = paid ${c[7]} + owed ${c[8]}`);
    earned += e; paid += p; owed += o;
  }
  const foot = await card.locator('tr.tot td').allInnerTexts();
  assert(Math.abs(n(foot[6]) - earned) <= 1 && Math.abs(n(foot[7]) - paid) <= 1 && Math.abs(n(foot[8]) - owed) <= 1, 'the Total row adds up the workers');
  const t = await text();
  assert(new RegExp(`Still owed for it\\s*₹${owed.toLocaleString('en-IN')}`).test(t), 'the Still owed tile matches the table');
  assert(/Murugan[\s\S]*Part paid/.test(await card.innerText()), 'a worker with wages still due shows Part paid');
  const br = await page.locator('.v2-card', { hasText: /By rate, all workers/i }).innerText();
  assert(/₹6 a kg/.test(br) && new RegExp(`₹${earned.toLocaleString('en-IN')}`).test(br), 'By rate, all workers lists ₹6 a kg and adds up to what was earned');
  const fw = page.locator('.v2-card', { hasText: /Field work in this period/i });
  assert(/Weeding[\s\S]*3 people × 1 day × ₹450/.test(await fw.innerText()) && /8 bags × ₹200/.test(await fw.innerText()), 'field work is listed as group work with how it was paid');
  await page.getByRole('button', { name: 'This year' }).click(); await page.waitForTimeout(300);
  await rows.first().click(); await page.waitForTimeout(400);
  assert(/^#\/worker\//.test(await page.evaluate(() => window.location.hash)) && /DAY BY DAY/i.test(await text()), 'tapping a worker opens their day-by-day earnings');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://localhost:4173/#/tea/wages'); await page.waitForTimeout(500);
  assert(await page.evaluate(() => document.documentElement.scrollWidth) <= 390 && /Murugan[\s\S]*Still owed/.test(await text()), 'on a phone each worker is a block and nothing runs off the screen');
  assert(!errs.length, 'no page errors ' + errs.join(' | '));
  await browser.close(); console.log('ALL PASSED');
})().catch((e) => { console.log(e.message.slice(0, 700)); process.exit(1); });
