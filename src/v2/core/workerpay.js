// Tea → Worker wages: for a chosen period, what each worker earned and how —
// harvest days, kg, the rate(s), daily wages — and how much of it has been
// paid and how much is still owed. Payments clear the oldest days first (the
// same rule as everywhere else in the app), so "still owed" for a period is
// whatever of those days' wages is not yet covered.
// Field work (weeding, pruning, manure…) is recorded as a group (people ×
// days × rate, not by name), so it is listed separately with its own status.
import { inRange, sum, r2 } from './util';

const rateText = (m, unit) => [...m.entries()].sort((a, b) => b[1] - a[1])
  .map(([rate, n]) => `₹${Number.isInteger(rate) ? rate : rate.toFixed(2)}${unit(n)}`).join(', ');

// one line per rate: per kg (kg, days, amount) and per day (days, amount)
function rateLines(rows) {
  const m = new Map();
  rows.forEach((r) => {
    if (r.kgRate > 0 && (r.netKg > 0 || r.kgWage > 0)) {
      const k = `kg|${r.kgRate}`;
      const x = m.get(k) || { kind: 'kg', rate: r.kgRate, kg: 0, dates: new Set(), amount: 0 };
      x.kg = r2(x.kg + r.netKg); x.amount = r2(x.amount + r.kgWage); x.dates.add(r.date); m.set(k, x);
    }
    if (r.dayWage > 0) {
      const rate = r2(r.dayWage / (r.days || 1));
      const k = `day|${rate}`;
      const x = m.get(k) || { kind: 'day', rate, kg: 0, days: 0, dates: new Set(), amount: 0 };
      x.days = r2((x.days || 0) + (r.days || 1)); x.amount = r2(x.amount + r.dayWage); x.dates.add(r.date); m.set(k, x);
    }
  });
  return [...m.values()].map(({ dates, ...x }) => ({ ...x, days: x.kind === 'kg' ? dates.size : x.days }))
    .sort((a, b) => (a.kind === b.kind ? b.amount - a.amount : a.kind === 'kg' ? -1 : 1));
}

export function workerPayBreakdown(books, period) {
  const workers = books.workers.map((w) => {
    const rows = w.rows.filter((r) => inRange(r.date, period));
    const pay = w.pay.filter((e) => inRange(e.date, period));
    const adv = w.advances.filter((e) => inRange(e.date, period));
    if (!rows.length && !pay.length && !adv.length) return null;
    const kgRows = rows.filter((r) => r.kgRate > 0 && r.netKg > 0);
    const dayRows = rows.filter((r) => r.dayWage > 0);
    const kgByRate = new Map();
    kgRows.forEach((r) => kgByRate.set(r.kgRate, r2((kgByRate.get(r.kgRate) || 0) + r.netKg)));
    const daysByRate = new Map();
    dayRows.forEach((r) => { const rate = r2(r.dayWage / (r.days || 1)); daysByRate.set(rate, r2((daysByRate.get(rate) || 0) + (r.days || 1))); });
    const earned = r2(sum(rows, (r) => r.wage));
    const owed = r2(Math.min(earned, sum(w.unpaid.filter((r) => inRange(r.date, period)), (r) => r.remaining)));
    const kinds = [kgRows.length ? 'Harvest, by the kg' : '', dayRows.length ? 'Harvest, daily wage' : ''].filter(Boolean);
    return {
      id: w.id, name: w.name, active: w.active !== false,
      days: new Set(rows.map((r) => r.date)).size,
      kg: r2(sum(rows, (r) => r.netKg)),
      kgWage: r2(sum(rows, (r) => r.kgWage)),
      rates: kgByRate.size ? rateText(kgByRate, (kg) => (kgByRate.size > 1 ? ` on ${kg.toFixed(1)} kg` : ' a kg')) : '',
      dayDays: r2(sum(dayRows, (r) => r.days || 1)),
      dayWage: r2(sum(rows, (r) => r.dayWage)),
      dayRates: daysByRate.size ? rateText(daysByRate, (d) => ` a day${daysByRate.size > 1 ? ` × ${d}` : ''}`) : '',
      byRate: rateLines(rows),
      kinds: kinds.join(' · ') || (pay.length || adv.length ? 'No work in this period' : ''),
      earned, owed, paidFor: r2(earned - owed),
      status: earned < 0.5 ? 'none' : owed < 0.5 ? 'paid' : owed > earned - 0.5 ? 'owed' : 'part',
      paidInPeriod: r2(sum(pay, (e) => e.amount)),
      advanceTakenBack: r2(sum(pay, (e) => Number(e.advanceRecovered) || 0)),
      advanceGiven: r2(sum(adv, (e) => e.amount)),
      advanceBalance: w.advanceBalance,
    };
  }).filter(Boolean).sort((a, b) => b.earned - a.earned || a.name.localeCompare(b.name));

  const fieldWork = books.work.filter((w) => inRange(w.date, period) && !w.byLessee && w.labour > 0).map((w) => ({
    id: w.id, date: w.date, fieldName: w.fieldName || 'No field', type: w.typeLabel,
    how: w.labourMode === 'bag' ? `${w.bags} bags × ₹${w.rate}`
      : w.labourMode === 'fixed' ? 'Fixed amount'
        : `${w.people || 1} ${Number(w.people) === 1 ? 'person' : 'people'} × ${w.days} ${Number(w.days) === 1 ? 'day' : 'days'} × ₹${w.rate}`,
    labour: w.labour,
    owed: r2(Math.max(0, Math.min(w.labour, w.due || 0))),
    status: (w.due || 0) < 0.5 ? 'paid' : (w.due || 0) >= w.cost - 0.5 ? 'owed' : 'part',
  })).sort((a, b) => b.date.localeCompare(a.date));

  const t = (k) => r2(sum(workers, (w) => w[k]));
  // every worker together, one line per rate
  const all = new Map();
  workers.forEach((w) => w.byRate.forEach((x) => {
    const k = `${x.kind}|${x.rate}`;
    const y = all.get(k) || { kind: x.kind, rate: x.rate, kg: 0, days: 0, amount: 0, workers: 0 };
    y.kg = r2(y.kg + x.kg); y.days = r2(y.days + x.days); y.amount = r2(y.amount + x.amount); y.workers += 1; all.set(k, y);
  }));
  const byRate = [...all.values()].sort((a, b) => (a.kind === b.kind ? b.amount - a.amount : a.kind === 'kg' ? -1 : 1));
  return {
    workers, fieldWork, byRate,
    totals: {
      days: sum(workers, (w) => w.days), kg: t('kg'), kgWage: t('kgWage'), dayDays: t('dayDays'), dayWage: t('dayWage'),
      earned: t('earned'), paidFor: t('paidFor'), owed: t('owed'), paidInPeriod: t('paidInPeriod'), advanceGiven: t('advanceGiven'),
      fieldLabour: r2(sum(fieldWork, (f) => f.labour)), fieldOwed: r2(sum(fieldWork, (f) => f.owed)),
    },
  };
}
