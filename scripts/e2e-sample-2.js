const { chromium } = require('playwright');
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); console.log('ok  ', m); };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('dialog', (d) => d.accept());
  const nav = async (h) => { await page.evaluate((x) => { window.location.hash = x; }, h); await page.waitForTimeout(300); };
  const text = () => page.locator('.v2-main').innerText();
  await page.goto('http://localhost:4173/#/'); await page.waitForSelector('.v2-h');

  // the receipt of 13 Nov: two columns, each with its own deduction
  await nav('/harvest');
  const col1 = [25, 28, 28, 22, 27, 32, 29], col2 = [24, 25, 23, 17, 26, 23, 26];
  await page.getByRole('button', { name: 'For each worker' }).click();
  for (let i = 0; i < col1.length; i++) { await page.getByLabel(`Worker 1 bag ${i + 1} kg`).fill(String(col1[i])); if (i < col1.length - 1) await page.getByLabel(`Worker 1 bag ${i + 1} kg`).press('Enter'); }
  await page.getByLabel('Worker 1 deducted for water').fill('3');
  await page.getByLabel('Worker 1 deducted for bags').fill('4');
  await page.getByRole('button', { name: '+ Add another worker' }).click();
  await page.getByLabel('Worker 2 name').selectOption({ label: 'Selvi' });
  for (let i = 0; i < col2.length; i++) { await page.getByLabel(`Worker 2 bag ${i + 1} kg`).fill(String(col2[i])); if (i < col2.length - 1) await page.getByLabel(`Worker 2 bag ${i + 1} kg`).press('Enter'); }
  await page.getByLabel('Worker 2 deducted for bags').fill('5');
  await page.getByLabel('Worker 2 deducted for other').fill('1');
  await page.getByLabel('Worker 2 other deduction comment').fill('Coarse leaf');
  let t = await text();
  assert(/355\.0 kg weighed\s*\d+ bags · 13\.0 kg deducted[\s\S]*?342\.0 kg net/.test(t), 'receipt total bar: 355 weighed, 13 deducted, 342 net');
  const row = async (n) => (await page.locator('.v2-hrow').nth(n).innerText()).replace(/\s+/g, ' ');
  assert(/7\.0\D+184\.0[^₹]*₹1,104/.test(await row(0)) && /184\.0 kg × ₹6\s*₹1,104/.test(t), 'column 1 row: 7 deducted, 184 net, wages 184 kg x 6 = 1,104 as on the slip');
  assert(/6\.0\D+158\.0[^₹]*₹948/.test(await row(1)) && /158\.0 kg × ₹6\s*₹948/.test(t), 'column 2 row: 6 deducted, 158 net, wages 158 kg x 6 = 948 as on the slip');
  await page.getByRole('button', { name: 'Save harvest' }).click(); await page.waitForTimeout(400);
  const rec = page.locator('.v2-rec').filter({ hasText: '355.0' }).first();
  if (await rec.count()) await rec.getByRole('button', { name: /Edit entry/ }).click();
  else await page.locator('tr.tap').filter({ hasText: '355.0' }).first().click().catch(() => {});
  await page.waitForTimeout(300);
  t = await text();
  assert(/Edit harvest/.test(await page.locator('.v2-h').innerText()) && await page.getByLabel('Worker 1 deducted for water').inputValue() === '3' && await page.getByLabel('Worker 1 deducted for bags').inputValue() === '4' && await page.getByLabel('Worker 2 deducted for other').inputValue() === '1' && await page.getByLabel('Worker 2 other deduction comment').inputValue() === 'Coarse leaf', 'reopening the harvest shows water, bags, other and the comment for each worker');
  await nav('/tea/account');
  await page.getByRole('button', { name: 'This month' }).click();
  await nav('/reports/entries');
  t = await text();
  assert(/Harvest · Upper field · 342\.0 kg/.test(t), 'the new harvest is listed under Every entry');
  await page.getByLabel('Delete this harvest').first().click(); await page.waitForTimeout(300);
  assert(!/Harvest · Upper field · 342\.0 kg/.test(await text()), 'the bin icon deletes it from the list');
  await nav('/settings/bin');
  assert(/harvest 2026-11-21 355 kg/.test(await text()), 'and it is in the recycle bin');
  await page.getByRole('button', { name: 'Bring back' }).click(); await page.waitForTimeout(300);
  await nav('/settings/checks');
  assert(/All agree/.test(await text()), 'totals check passes with per-worker deductions');

  // usual agent for a field, with dates
  await nav('/settings/lists');
  await page.getByRole('button', { name: 'Fields', exact: true }).click();
  await page.locator('button.v2-row.tap', { hasText: 'Upper field' }).click();
  await page.getByRole('button', { name: '+ Set the usual agent' }).click();
  await page.getByLabel('Agent').first().selectOption({ label: 'Agent B' });
  await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForTimeout(300);
  await nav('/harvest');
  await page.getByLabel('Field').first().selectOption({ label: 'Upper field' }); await page.waitForTimeout(200);
  assert(await page.locator('select').nth(1).evaluate((el) => el.options[el.selectedIndex].text) === 'Agent B', 'choosing Upper field fills in Agent B');
  assert(/Usual agent for this field/.test(await text()), 'and says it is the usual agent');
  await page.getByLabel('Field').first().selectOption({ label: 'Road field' }); await page.waitForTimeout(200);
  assert(await page.locator('select').nth(1).evaluate((el) => el.options[el.selectedIndex].text) === 'Agent B', 'a field with no usual agent leaves the agent as it was');

  // location pasted from Google Maps
  await nav('/settings/lists');
  await page.getByRole('button', { name: 'Fields', exact: true }).click();
  await page.locator('button.v2-row.tap', { hasText: 'Road field' }).click();
  await page.getByLabel('Position from Google Maps').fill('https://www.google.com/maps/place/X/@11.30,76.70,17z/data=!3d11.3412!4d76.7821');
  await page.getByRole('button', { name: 'Use', exact: true }).click();
  assert(/11\.34, 76\.78/.test(await text()), 'a pasted Google Maps address sets the position');
  await browser.close(); console.log('ALL PASSED');
})().catch((e) => { console.log(e.message.slice(0, 600)); process.exit(1); });
