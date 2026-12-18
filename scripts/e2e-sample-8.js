// A different ₹ per kg for one worker on one harvest: needs a reason, the wage
// uses it, and it is still there when the harvest is opened again. The harvest
// log marks that day and shows the average rate; Tea → Analytics shows where
// each kg's price goes, and its lines add up.
// Runs against a REACT_APP_DEMO=1 build served on 4173.
const { chromium } = require('playwright');
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); console.log('ok  ', m); };
(async () => {
  const browser = await chromium.launch();
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    const nav = async (h) => { await page.evaluate((x) => { window.location.hash = x; }, h); await page.waitForTimeout(300); };
    const text = () => page.locator('.v2-main').innerText();
    await page.goto('http://localhost:4173/#/'); await page.waitForSelector('.v2-h');

    await nav('/harvest');
    await page.getByLabel('Worker 1 bag 1 kg').fill('40');
    await page.getByRole('button', { name: 'Different ₹ per kg for someone today?' }).click();
    let t = await text();
    assert(/Usual rate ₹6 a kg/.test(t), `${width}px: shows the worker's usual rate`);
    await page.getByLabel('₹ per kg this time').fill('7');
    t = await text();
    assert(/kg × ₹7/.test(t) && /Different rate this time/.test(t), `${width}px: the wage line uses ₹7 and says it is different`);
    await page.getByRole('button', { name: 'Save harvest' }).click(); await page.waitForTimeout(300);
    assert(/Say why .* gets ₹7 a kg/.test(await page.locator('body').innerText()), `${width}px: will not save without a reason`);
    await page.getByLabel('Why?').fill('Steep slope');
    assert(/Different rate this time: Steep slope/.test(await text()), `${width}px: the reason shows under the wage`);
    await page.getByRole('button', { name: 'Save harvest' }).click(); await page.waitForTimeout(400);
    assert(/Harvest saved/.test(await page.locator('body').innerText()), `${width}px: harvest saves`);

    await nav('/tea/harvest');
    // phone: one card per day with "Edit entry"; computer: a table, tap the row
    if (width < 900) await page.getByRole('button', { name: /Edit entry/ }).first().click();
    else await page.locator('tbody tr').first().click();
    await page.waitForTimeout(400);
    t = await text();
    assert(/kg × ₹7/.test(t) && /Different rate this time: Steep slope/.test(t), `${width}px: opened again, it keeps ₹7 and the reason`);
    // harvest log: a mark on that day, and the average rate at the bottom
    await nav('/tea/harvest');
    t = await text();
    assert(await page.locator('.v2-ratemark', { hasText: '₹7' }).count() > 0, `${width}px: the harvest log marks the day with ₹7`);
    assert(/Average agent rate\s*₹\d+\.\d\d a kg|Average agent rate\s*Not known yet/.test(t), `${width}px: the harvest log shows the average agent rate`);
    // analytics: where each kg's price goes, adding up
    await nav('/tea/analytics');
    const card = page.locator('.v2-card', { hasText: "Where each kg's price goes" });
    t = await card.innerText();
    const money = (re) => Number((t.match(re) || [])[1]);
    const before = money(/Rate before deductions[\s\S]*?₹([\d.]+)/), agent = money(/The deductions cost you ₹[\d.]+ a kg\s*₹([\d.]+)/), keep = money(/what you keep\)[\s\S]*?in this period\s*₹(-?[\d.]+)/);
    const deds = [...t.matchAll(/deduction \([\d.,]+ kg\)[\s\S]*?− ₹([\d.]+)/g)].reduce((a, m) => a + Number(m[1]), 0);
    assert(before > 0 && agent > 0 && Math.abs(before - deds - agent) < 0.03, `${width}px: analytics: ₹${before} before deductions − ₹${deds.toFixed(2)} = agent rate ₹${agent}`);
    assert(/Worker wages/.test(t) && keep > 0 && keep < agent, `${width}px: analytics shows wages, upkeep and what you keep (₹${keep})`);
    assert(!errors.length, `${width}px: no page errors ${errors.join(' | ')}`);
    await page.close();
  }
  await browser.close();
  console.log('ALL PASSED');
})().catch((e) => { console.error(e.message); process.exit(1); });
