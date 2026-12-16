import { buildBooks } from './books';
import { sampleData, SAMPLE_TODAY } from './sample';
import { wageWhatIf } from './whatif';
import { sum, r2, inRange } from './util';

const b = buildBooks(sampleData(), SAMPLE_TODAY);
const year = { from: '2026-04-01', to: '2027-03-31' };
const w = wageWhatIf(b, year, { rate: 7 });
const rows = b.deliveries.filter((d) => inRange(d.date, year)).flatMap((d) => d.workers.filter((x) => x.kgRate > 0 && x.netKg > 0));

describe('wage what-if', () => {
  test('today: kg and wages match the harvests of the period', () => {
    expect(w.kg).toBe(r2(sum(rows, (r) => r.netKg)));
    expect(w.wagesNow).toBe(r2(sum(rows, (r) => r.kgWage)));
    expect(w.usualRate).toBe(6);
  });
  test('saying yes to ₹7 costs about ₹1 more on every kg', () => {
    expect(Math.abs(w.yes.extra - w.kg)).toBeLessThan(rows.length); // rounding to whole rupees per row
    expect(w.yes.avgRate).toBeCloseTo(7, 1);
    expect(w.yes.profitAfter).toBeCloseTo(w.profit - w.yes.extra, 2);
    expect(r2(sum(w.perWorker, (p) => p.then - p.now))).toBeCloseTo(w.yes.extra, 0);
  });
  test('every other proposal costs less than saying yes, and none costs less than today', () => {
    w.options.filter((o) => o.key !== 'yes' && o.key !== 'bonus').forEach((o) => {
      expect(o.extra).toBeLessThan(w.yes.extra);
      expect(o.extra).toBeGreaterThanOrEqual(0);
    });
    expect(w.options.find((o) => o.key === 'half').gets).toMatch(/₹6\.5 a kg/);
  });
  test('a daily target above anyone\'s day costs nothing; zero bonus costs nothing', () => {
    const v = wageWhatIf(b, year, { rate: 7, threshold: 100000, bonus: 0 });
    expect(v.options.find((o) => o.key === 'above').extra).toBe(0);
    expect(v.options.find((o) => o.key === 'bonus').extra).toBe(0);
  });
  test('the daily target and bonus days start from a typical day and month in the records', () => {
    expect(w.threshold).toBe(w.typicalDayKg);
    expect(w.minDays).toBe(w.typicalDays);
    expect(w.options.find((o) => o.key === 'bonus').extra).toBeGreaterThan(0);
    const none = wageWhatIf(b, year, { rate: 7, minDays: 31 }).options.find((o) => o.key === 'bonus');
    expect(none.nobody).toBe(true);
    expect(none.note).toMatch(/No one would have earned this/);
  });
  test('a period with no harvest gives nothing to show', () => {
    expect(wageWhatIf(b, { from: '2099-01-01', to: '2099-12-31' }, { rate: 7 })).toBeNull();
  });
});
