import { buildBooks } from './books';
import { sampleData, SAMPLE_TODAY } from './sample';
import { chartMonths, leafByMonth, moneyByMonth, agentRateByMonth, fieldBars, agentBars, workerBars, costBars, rentBars } from './analytics';
import { sum, r2, inRange } from './util';

const b = buildBooks(sampleData(), SAMPLE_TODAY);
const year = { from: '2026-04-01', to: '2027-03-31' };
const all = { from: '2000-01-01', to: '2099-12-31' };

describe('chart numbers agree with the books', () => {
  test('months run from the first record to today, never past it, at most 24', () => {
    const ms = chartMonths(b, all);
    expect(ms[ms.length - 1]).toBe(SAMPLE_TODAY.slice(0, 7));
    expect(ms.length).toBeLessThanOrEqual(24);
    expect(chartMonths(b, { from: '2099-01-01', to: '2099-12-31' })).toEqual([]);
  });
  test('leaf by month adds up to the net kg of the period', () => {
    const rows = leafByMonth(b, year);
    const want = sum(b.deliveries.filter((d) => inRange(d.date, year)), (d) => d.net);
    expect(r2(sum(rows, (r) => r.net))).toBe(r2(want));
    rows.forEach((r) => { if (r.waterPct != null) expect(r.waterPct).toBeGreaterThanOrEqual(0); });
  });
  test('income and costs by month add up to the profit report of the period', () => {
    const rows = moneyByMonth(b, year, 'all');
    const p = b.pnl(year);
    expect(r2(sum(rows, (r) => r.in))).toBe(r2(p.incomeTotal));
    expect(r2(sum(rows, (r) => r.out - 0))).toBeCloseTo(r2(p.regular + p.oneTimeTotal + p.equipShare), 0);
    expect(r2(sum(rows, (r) => r.profit))).toBeCloseTo(p.profit, 0);
  });
  test('leaf charts start at the first harvest of the period', () => {
    const rows = leafByMonth(b, all);
    expect(rows[0].days).toBeGreaterThan(0);
  });
  test('agent rates: at most four lines (three agents and "Other agents"), each month the kg-weighted rate', () => {
    const { months, series } = agentRateByMonth(b, year);
    expect(series.length).toBeLessThanOrEqual(4);
    series.forEach((s) => expect(s.values).toHaveLength(months.length));
    const a = b.byAgent(year).find((x) => x.avgRate);
    const s = series.find((x) => x.key === a.id);
    expect(s.values.some((v) => v != null)).toBe(true);
  });
  test('bars match the reports, largest first, with nothing empty', () => {
    const f = fieldBars(b, year); const ag = agentBars(b, year); const w = workerBars(b, year);
    [f.netKg, f.kgPerAcre, ag.netKg, ag.avgRate, w.netKg, w.earned].forEach((rows) => {
      rows.forEach((r, i) => { expect(r.value).not.toBe(0); if (i) expect(r.value).toBeLessThanOrEqual(rows[i - 1].value); });
    });
    expect(r2(sum(w.earned, (r) => r.value))).toBe(r2(sum(b.byWorker(year), (x) => x.earned)));
    const costs = costBars(b, year, 'all'); const p = b.pnl(year);
    expect(r2(sum(costs, (r) => r.value))).toBe(r2(p.regular + p.oneTimeTotal + p.equipShare));
    expect(r2(sum(rentBars(b, year), (r) => r.value))).toBe(r2(sum(b.entries.filter((e) => e.kind === 'rent' && e.propertyId && inRange(e.date, year)), (e) => e.amount)));
  });
});

describe('where the agent price per kg goes', () => {
  const { rateBreakdown } = require('./analytics');
  const { buildBooks } = require('./books');
  const { sampleData, SAMPLE_TODAY } = require('./sample');
  const bk = buildBooks(sampleData(), SAMPLE_TODAY);
  const period = { from: '2026-01-01', to: SAMPLE_TODAY };
  const r = rateBreakdown(bk, period);
  test('the lines add up: before deductions − deductions = agent rate; − wages − upkeep = kept', () => {
    expect(r.agentRate).toBeGreaterThan(0);
    expect(Math.abs(r.beforeDed - r.dedPerKg - r.agentRate)).toBeLessThan(0.02);
    const costs = r.costs.reduce((s, c) => s + c.perKg, 0);
    expect(Math.abs(r.agentRate - costs - r.keepPerKg)).toBeLessThan(0.05 + r.costs.length * 0.005);
  });
  test('wages per kg are about the ₹6 rate, and upkeep matches the profit report less wages', () => {
    expect(r.wagesPerKg).toBeGreaterThan(5);
    expect(r.wagesPerKg).toBeLessThan(8);
    const p = bk.pnl(period, { business: 'tea' });
    const upkeep = p.regular - (p.expense.get('Worker wages') || 0) + p.oneTimeTotal + p.equipShare;
    expect(Math.abs(r.costs.filter((c) => c.upkeep).reduce((s, c) => s + c.amount, 0) - upkeep)).toBeLessThan(1);
  });
  test('nothing harvested gives nothing', () => {
    expect(rateBreakdown(bk, { from: '1999-01-01', to: '1999-12-31' })).toBeNull();
  });
});
