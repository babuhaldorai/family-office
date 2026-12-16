// Reports → Charts (every chart drawn, tooltip, table view, filters), the harvest
// form as one spreadsheet line per worker on a wide screen, and the payment form
// in two columns. Runs against a REACT_APP_DEMO=1 build served on 4173.
const { chromium } = require('playwright');
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); console.log('ok  ', m); };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const text = () => page.locator('.v2-main').innerText();
  await page.goto('http://localhost:4173/#/reports/charts'); await page.waitForSelector('.v2-h');
  await page.getByRole('button', { name: 'All', exact: true }).first().click(); await page.waitForTimeout(400);
  let t = await text();
  const titles = ['Income and costs, by month', 'Profit, by month', 'Costs, by type', 'Rent received, by house', 'Net kg of leaf, by month', 'Rain, by month',
    'Rate paid by agents, by month', 'Water deducted, by month', 'Leaf per acre, by field', 'Profit, by field', 'Leaf sold, by agent', 'Average rate, by agent',
    'Water deducted, by agent', 'Leaf picked, by worker', 'Wages earned, by worker'];
  assert(titles.every((x) => t.toUpperCase().includes(x.toUpperCase())), `all ${titles.length} charts are on the page`);
  assert(await page.locator('.v2-chart svg').count() >= 6 && await page.locator('.v2-hbar').count() >= 10, 'month charts are drawn and the ranked bars are filled');
  assert(!/Nothing recorded in this period/.test(t), 'no chart is empty for all time');
  const money = page.locator('.v2-card', { hasText: /Income and costs, by month/i });
  await money.locator('rect[tabindex]').last().hover();
  assert(/Nov 2026[\s\S]*₹[\d,]+\s*Income[\s\S]*₹[\d,]+\s*Costs/.test(await money.innerText()), 'pointing at a month shows its income and costs');
  await money.getByRole('button', { name: 'Table' }).click();
  assert(/MONTH[\s\S]*INCOME[\s\S]*COSTS/i.test(await money.innerText()) && /Nov 2026/.test(await money.innerText()), '"Table" shows the same numbers as a table');
  await money.getByRole('button', { name: 'Chart' }).click();
  const rate = page.locator('.v2-card', { hasText: /Rate paid by agents/i });
  await rate.scrollIntoViewIfNeeded();
  const box = await rate.locator('.v2-chart > svg').boundingBox();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2);
  assert(/₹2\d\.\d\d\s*Agent A[\s\S]*Agent B/.test(await rate.innerText()), 'the rate chart crosshair lists every agent for that month');
  await page.getByRole('group', { name: 'Money for' }).getByRole('button', { name: 'Rentals', exact: true }).click(); await page.waitForTimeout(300);
  assert(!/Lakshmi/.test(await page.locator('.v2-card', { hasText: /Costs, by type/i }).innerText()) && /Painting/.test(await page.locator('.v2-card', { hasText: /Costs, by type/i }).innerText()), '"Rentals" narrows the money charts to rental costs');
  await page.getByRole('button', { name: 'This week' }).click(); await page.waitForTimeout(300);
  assert(/Nothing recorded in this period|No numbers in this period/.test(await text()), 'a period with little in it says so instead of drawing empty charts');

  // harvest form on a wide screen: one line per worker, like a spreadsheet
  await page.goto('http://localhost:4173/#/harvest'); await page.waitForSelector('.v2-h');
  await page.getByRole('button', { name: 'For each worker' }).click();
  await page.getByLabel('Worker 1 bag 1 kg').fill('50'); await page.getByLabel('Worker 1 bag 1 kg').press('Enter');
  await page.getByLabel('Worker 1 bag 2 kg').fill('40');
  await page.getByLabel('Worker 1 deducted for water').fill('3');
  const y = async (label) => Math.round((await page.getByLabel(label).boundingBox()).y);
  assert(await y('Worker 1 bag 1 kg') === await y('Worker 1 deducted for water') && await y('Worker 1 name') === await y('Worker 1 deducted for other'), 'bags, water, bags, other sit on the same line as the worker');
  assert(/WATER\s*BAGS\s*OTHER\s*DED\s*NET/i.test(await page.locator('.v2-hhead').innerText()), 'the heading names every column');
  assert(/90\.0 kg weighed[\s\S]*3\.0 kg deducted \(water 3\.0[\s\S]*87\.0 kg net/.test(await page.locator('.v2-htot').innerText()), 'the total bar: 90 weighed, 3 deducted (water 3), 87 net');
  const card = await page.locator('.v2-card', { hasText: /Workers and bags/i }).boundingBox();
  assert(card.width > 1000, `the harvest form uses the width of the screen (${Math.round(card.width)}px)`);

  // payment form: two columns
  await page.goto('http://localhost:4173/#/pay?type=agent'); await page.waitForTimeout(400);
  const left = await page.locator('.v2-card', { hasText: /Which deliveries/i }).boundingBox();
  const right = await page.locator('.v2-card', { hasText: /Amount actually received/i }).boundingBox();
  assert(right.x > left.x + left.width - 1 && Math.abs(right.y - left.y) < 200, 'agent payment: deliveries on the left, amount and how on the right');

  // phone: the harvest rows keep the deduction line under the worker
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://localhost:4173/#/harvest'); await page.waitForSelector('.v2-h');
  await page.getByRole('button', { name: 'For each worker' }).click();
  assert(await y('Worker 1 deducted for water') > await y('Worker 1 bag 1 kg') + 30, 'on a phone the water / bags / other line is under the worker');
  assert(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, 'and nothing runs off the phone screen');
  // Reports → Wage what-if: what ₹7 would cost, and the other proposals
  await page.goto('http://localhost:4173/#/insights/whatif'); await page.waitForSelector('.v2-h');
  t = await text();
  assert(/IF YOU SAY YES TO ₹7/i.test(t) && /More in wages a year\s*₹[\d,]+/.test(t), 'what-if starts at the usual rate + ₹1 (₹7) and shows the yearly cost');
  for (const name of ['Meet halfway', 'clean leaf', 'a day', 'busy months', 'regular work', 'when the agent pays']) assert(new RegExp(name).test(t), `proposal listed: ${name}`);
  assert(/We can offer/.test(t) && !/That adds about ₹0 a year/.test(t), 'the suggested offer is one the workers would actually get something from');
  const yesYear = async () => Number((await text()).match(/More in wages a year\s*₹([\d,]+)/)[1].replace(/,/g, ''));
  const at7 = await yesYear();
  await page.getByLabel('Rate asked').fill('8'); await page.waitForTimeout(200);
  assert(/IF YOU SAY YES TO ₹8/i.test(await text()) && Math.abs(await yesYear() - 2 * at7) < at7 * 0.05, 'asking ₹8 costs about twice as much as ₹7');
  assert(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, 'the what-if page fits the phone screen');

  assert(!errs.length, 'no page errors ' + errs.join(' | '));
  await browser.close(); console.log('ALL PASSED');
})().catch((e) => { console.log(e.message.slice(0, 700)); process.exit(1); });
