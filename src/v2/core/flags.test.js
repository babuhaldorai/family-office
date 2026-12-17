import { buildBooks } from './books';
import { sampleData, SAMPLE_TODAY } from './sample';
import { monthlySeries, momChange, findOutliers, forecastNext, teaFlags, rentalFlags } from './flags';
import { yearOnYear } from './analytics';
import { sum, r2, monthKey, periodFor } from './util';

const b = buildBooks(sampleData(), SAMPLE_TODAY);

describe('the building blocks', () => {
  test('monthly series sums by month, oldest first', () => {
    const s = monthlySeries([{ d: '2026-05-03', v: 2 }, { d: '2026-04-10', v: 1 }, { d: '2026-05-20', v: 3 }], (x) => x.d, (x) => x.v);
    expect(s).toEqual([{ month: '2026-04', total: 1 }, { month: '2026-05', total: 5 }]);
  });
  test('month-on-month change needs two months and a non-zero base', () => {
    expect(momChange([{ month: '2026-04', total: 1 }])).toBeNull();
    expect(momChange([{ month: '2026-04', total: 0 }, { month: '2026-05', total: 5 }])).toBeNull();
    expect(momChange([{ month: '2026-04', total: 100 }, { month: '2026-05', total: 80 }]).pctChange).toBeCloseTo(-20);
  });
  test('outliers need three items and some spread', () => {
    expect(findOutliers([1, 2], (x) => x, String)).toEqual([]);
    expect(findOutliers([5, 5, 5], (x) => x, String)).toEqual([]);
    const o = findOutliers([10, 10, 10, 10, 30], (x) => x, String, 1.2);
    expect(o).toHaveLength(1);
    expect(o[0].value).toBe(30);
  });
  test('forecast needs three months and is never negative', () => {
    expect(forecastNext([{ total: 1 }, { total: 2 }])).toBeNull();
    expect(forecastNext([{ total: 100 }, { total: 200 }, { total: 300 }]).next).toBeCloseTo(300);
    expect(forecastNext([{ total: 300 }, { total: 100 }, { total: 0 }]).next).toBeGreaterThanOrEqual(0);
  });
});

describe('flags from the sample books', () => {
  test('tea: only full months are compared, and every flag has wording', () => {
    const t = teaFlags(b);
    t.marginSeries.concat(t.kgSeries, t.maintSeries).forEach((s) => expect(s.month < monthKey(SAMPLE_TODAY)).toBe(true));
    t.flags.forEach((f) => { expect(['high', 'medium', 'low']).toContain(f.severity); expect(f.text.length).toBeGreaterThan(10); });
    // the kg series adds up to the net kg of the full months
    const want = sum(b.deliveries.filter((d) => monthKey(d.date) < monthKey(SAMPLE_TODAY)), (d) => d.net);
    expect(r2(sum(t.kgSeries, (s) => s.total))).toBe(r2(want));
  });
  test('tea: wages owed are flagged when a worker is owed', () => {
    const owed = b.workers.filter((w) => w.due > 0.5);
    expect(teaFlags(b).flags.some((f) => f.area === 'Worker payments')).toBe(owed.length > 0);
  });
  test('rentals: unpaid rent is flagged for every tenancy with a balance', () => {
    const r = rentalFlags(b);
    const unpaid = b.tenancies.filter((t) => t.isActive && t.balance > 0.5);
    expect(r.flags.filter((f) => f.area === 'Rent')).toHaveLength(unpaid.length);
    r.netSeries.forEach((s) => expect(s.month < monthKey(SAMPLE_TODAY)).toBe(true));
  });
  test('flags are sorted with the most serious first', () => {
    const order = { high: 0, medium: 1, low: 2 };
    [teaFlags(b).flags, rentalFlags(b).flags].forEach((fs) => fs.forEach((f, i) => { if (i) expect(order[fs[i - 1].severity]).toBeLessThanOrEqual(order[f.severity]); }));
  });
});

describe('year on year', () => {
  test('three calendar years, the last one up to today, each agreeing with the profit report', () => {
    const y = yearOnYear(b);
    expect(y.years).toHaveLength(3);
    const last = y.years[2];
    expect(last.to).toBe(SAMPLE_TODAY);
    expect(last.partial).toBe(true);
    const p = b.pnl({ from: last.from, to: last.to });
    expect(last.income).toBe(r2(p.incomeTotal));
    expect(last.profit).toBe(p.profit);
  });
  test('years run January to December', () => {
    const y = yearOnYear(b);
    const last = y.years[2];
    expect(last.from).toBe(`${SAMPLE_TODAY.slice(0, 4)}-01-01`);
    expect(last.label).toBe(SAMPLE_TODAY.slice(0, 4));
    expect(y.monthNames[0]).toBe('Jan');
    expect(last.months[0].mk).toBe(`${SAMPLE_TODAY.slice(0, 4)}-01`);
    expect(periodFor('year', '2026-02-10')).toMatchObject({ from: '2026-01-01', to: '2026-12-31' });
    expect(periodFor('lastYear', '2026-02-10')).toMatchObject({ from: '2025-01-01', to: '2025-12-31' });
  });
  test('the months of a year add up to the year', () => {
    yearOnYear(b, 'tea').years.forEach((yr) => {
      const ms = yr.months.filter((m) => m.income != null);
      expect(r2(sum(ms, (m) => m.income))).toBe(yr.income);
      expect(r2(sum(ms, (m) => m.kg))).toBe(yr.kg);
    });
  });
});
