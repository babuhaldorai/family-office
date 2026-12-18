import { buildBooks } from './books';
import { sampleData, SAMPLE_TODAY } from './sample';
import { workerPayBreakdown } from './workerpay';
import { sum, r2, inRange } from './util';

const b = buildBooks(sampleData(), SAMPLE_TODAY);
const all = { from: '2000-01-01', to: '2099-12-31' };
const nov = { from: '2026-11-01', to: '2026-11-30' };

describe('worker wages for a period', () => {
  test('earned, kg and days match the harvest rows of each worker', () => {
    const p = workerPayBreakdown(b, nov);
    p.workers.forEach((x) => {
      const rows = b.workerById.get(x.id).rows.filter((r) => inRange(r.date, nov));
      expect(x.earned).toBe(r2(sum(rows, (r) => r.wage)));
      expect(x.kg).toBe(r2(sum(rows, (r) => r.netKg)));
      expect(x.days).toBe(new Set(rows.map((r) => r.date)).size);
      expect(x.kgWage + x.dayWage).toBeCloseTo(x.earned, 2);
      expect(x.paidFor + x.owed).toBeCloseTo(x.earned, 2);
    });
  });
  test('over all time, what is still owed equals each worker\'s due (when not paid ahead)', () => {
    workerPayBreakdown(b, all).workers.forEach((x) => {
      const w = b.workerById.get(x.id);
      expect(x.owed).toBeCloseTo(Math.max(0, w.due), 0);
    });
  });
  test('rates are listed, with kg against each when a worker had more than one', () => {
    const p = workerPayBreakdown(b, nov);
    p.workers.filter((x) => x.kg > 0).forEach((x) => expect(x.rates).toMatch(/^₹[\d.]+/));
    expect(p.workers.every((x) => ['paid', 'part', 'owed', 'none'].includes(x.status))).toBe(true);
  });
  test('field work in the period is listed as group work with its labour and status', () => {
    const p = workerPayBreakdown(b, { from: '2026-09-01', to: '2026-09-30' });
    const weeding = p.fieldWork.filter((f) => f.type === 'Weeding');
    expect(weeding.length).toBe(2);
    expect(weeding.map((f) => f.how)).toContain('3 people × 1 day × ₹450');
    expect(p.totals.fieldLabour).toBe(r2(sum(p.fieldWork, (f) => f.labour)));
  });
  test('daily wages and a second per-kg rate are shown with their days and kg', () => {
    const raw = sampleData();
    raw.deliveries.push(
      { id: 'x1', date: '2026-12-01', fieldId: 'f1', agentId: 'a1', bags: [{ kg: 40, workerId: 'w1' }], bagDed: 0, waterDed: 0, kgRates: { w1: 6.5 } },
      { id: 'x2', date: '2026-12-02', fieldId: 'f1', agentId: 'a1', bags: [{ kg: 30, workerId: 'w1' }, { kg: 20, workerId: 'w2' }], bagDed: 0, waterDed: 0, dayWork: [{ workerId: 'w2', days: 1, dayRate: 500 }] },
    );
    const bk = buildBooks(raw, '2026-12-05');
    const p = workerPayBreakdown(bk, { from: '2026-12-01', to: '2026-12-31' });
    const lak = p.workers.find((x) => x.name === 'Lakshmi');
    expect(lak.days).toBe(2);
    expect(lak.rates).toBe('₹6.50 on 40.0 kg, ₹6 on 30.0 kg');
    expect(lak.kgWage).toBe(Math.round(40 * 6.5) + 30 * 6);
    expect(lak.byRate).toEqual([
      { kind: 'kg', rate: 6.5, kg: 40, days: 1, amount: 260 },
      { kind: 'kg', rate: 6, kg: 30, days: 1, amount: 180 },
    ]);
    expect(p.byRate.find((x) => x.kind === 'day')).toMatchObject({ rate: 500, days: 1, amount: 500, workers: 1 });
    expect(r2(sum(p.byRate, (x) => x.amount))).toBe(p.totals.earned);
    const sel = p.workers.find((x) => x.name === 'Selvi');
    expect(sel.dayWage).toBe(500);
    expect(sel.dayDays).toBe(1);
    expect(sel.dayRates).toBe('₹500 a day');
    expect(sel.kinds).toMatch(/daily wage/);
  });
  test('a period with nothing in it lists nobody', () => {
    const p = workerPayBreakdown(b, { from: '2099-01-01', to: '2099-12-31' });
    expect(p.workers).toEqual([]);
    expect(p.fieldWork).toEqual([]);
  });
});
