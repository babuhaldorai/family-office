// Flags and forecasts for the Insights page, as the old app showed them:
// trends, outliers and a simple next-month forecast, worked out from the
// records alone. Ported from the old app's teaInsights / rentalInsights so the
// wording and thresholds are the ones the owner is used to, but reading the
// new books. Only full months are compared (the current month is still
// filling up, so comparing it would always look like a drop).
import { r2, sum, monthKey, inr, fmtMonth } from './util';

// [{ month: 'YYYY-MM', total }] summing value(x) by month of date(x), oldest first
export function monthlySeries(items, date, value) {
  const m = new Map();
  items.forEach((x) => { const mk = monthKey(date(x)); if (!mk) return; m.set(mk, (m.get(mk) || 0) + (Number(value(x)) || 0)); });
  return [...m.entries()].map(([month, total]) => ({ month, total: r2(total) })).sort((a, b) => a.month.localeCompare(b.month));
}

// latest month against the one before it; null with fewer than 2 months or a zero base
export function momChange(series) {
  if (series.length < 2) return null;
  const a = series[series.length - 1]; const b = series[series.length - 2];
  if (!b.total) return null;
  return { latestMonth: a.month, prevMonth: b.month, latest: a.total, prev: b.total, pctChange: ((a.total - b.total) / Math.abs(b.total)) * 100 };
}

const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const sd = (xs) => { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };

// items more than `threshold` standard deviations from the group's average; needs 3 or more
export function findOutliers(items, value, label, threshold = 1.5) {
  const vs = items.map(value);
  if (vs.length < 3) return [];
  const m = mean(vs); const s = sd(vs);
  if (!s) return [];
  return items.map((it, i) => ({ label: label(it), value: vs[i], deviation: (vs[i] - m) / s }))
    .filter((x) => Math.abs(x.deviation) >= threshold)
    .sort((a, b) => Math.abs(b.deviation) - Math.abs(a.deviation));
}

// straight-line trend blended with the average of the last 3 months; needs 3 months
export function forecastNext(series) {
  if (series.length < 3) return null;
  const ys = series.map((s) => s.total);
  const xs = ys.map((_, i) => i);
  const xm = mean(xs); const ym = mean(ys);
  const den = sum(xs, (x) => (x - xm) ** 2);
  const slope = den ? xs.reduce((s, x, i) => s + (x - xm) * (ys[i] - ym), 0) / den : 0;
  const trend = ym - slope * xm + slope * ys.length;
  const recent = mean(ys.slice(-3));
  return { slope, recentAvg: recent, next: Math.max(0, (trend + recent) / 2) };
}

const full = (series, today) => series.filter((s) => s.month < monthKey(today));
const rs = (n) => inr(Math.round(n));
const SEV = { high: 0, medium: 1, low: 2 };

export function teaFlags(books) {
  const today = books.today;
  const flags = [];

  // 1. what is left per kg after wages and field costs, month by month
  const months = new Map();
  const at = (mk) => { if (!months.has(mk)) months.set(mk, { kg: 0, value: 0, wages: 0, work: 0 }); return months.get(mk); };
  books.deliveries.filter((d) => d.value != null).forEach((d) => { const m = at(monthKey(d.date)); m.kg += d.net; m.value += d.value; m.wages += d.wages; });
  books.work.forEach((w) => { const mk = monthKey(w.date); if (months.has(mk)) months.get(mk).work += w.fieldCost || 0; });
  const marginSeries = full([...months.entries()].filter(([, m]) => m.kg > 0)
    .map(([month, m]) => ({ month, total: r2((m.value - m.wages - m.work) / m.kg) }))
    .sort((a, b) => a.month.localeCompare(b.month)), today);
  const mc = momChange(marginSeries);
  if (mc) {
    flags.push({
      severity: Math.abs(mc.pctChange) >= 15 ? 'high' : 'medium', area: 'Margin',
      text: `What is left per kg ${mc.pctChange >= 0 ? 'improved' : 'dropped'} ${Math.abs(mc.pctChange).toFixed(0)}% in ${fmtMonth(mc.latestMonth)} (₹${mc.latest.toFixed(2)} a kg) against ${fmtMonth(mc.prevMonth)} (₹${mc.prev.toFixed(2)} a kg).`,
    });
  }

  // 2. an agent paying well above or below the others
  const agentRates = books.byAgent({ from: '2000-01-01', to: '2099-12-31' }).filter((a) => a.avgRate != null);
  findOutliers(agentRates, (a) => a.avgRate, (a) => a.name, 1.2).forEach((o) => flags.push({
    severity: Math.abs(o.deviation) >= 2 ? 'high' : 'medium', area: 'Agent rate',
    text: `${o.label}'s average rate (₹${o.value.toFixed(2)} a kg) is ${o.deviation > 0 ? 'well above' : 'well below'} your other agents. Worth a quick check.`,
  }));

  // 3. wages not paid yet
  const owed = books.workers.filter((w) => w.due > 0.5).sort((a, b) => b.due - a.due);
  if (owed.length) {
    flags.push({
      severity: owed[0].due > 5000 ? 'high' : 'low', area: 'Worker payments',
      text: `${owed.length} ${owed.length === 1 ? 'worker is' : 'workers are'} owed wages, ${rs(sum(owed, (w) => w.due))} in all. The largest is ${owed[0].name} at ${rs(owed[0].due)}.`,
    });
  }

  // 4. agents yet to pay
  const waiting = books.agents.filter((a) => a.balance > 0.5 || a.unratedKg > 0);
  if (waiting.length) {
    const money = sum(waiting, (a) => Math.max(0, a.balance));
    const kgs = sum(waiting, (a) => a.unratedKg);
    flags.push({
      severity: money > 10000 || kgs > 300 ? 'high' : 'low', area: 'Agent payments',
      text: `${[money > 0.5 ? `${rs(money)} owed` : '', kgs > 0 ? `${kgs.toFixed(1)} kg not paid for yet` : ''].filter(Boolean).join(' and ')} across ${waiting.length} ${waiting.length === 1 ? 'agent' : 'agents'}.`,
    });
  }

  // 5. field costs jumping (manure, field work, materials, machine running)
  const costKinds = new Set(['stock', 'work', 'equipment_run']);
  const maintSeries = full(monthlySeries(books.entries.filter((e) => costKinds.has(e.kind)), (e) => e.date, (e) => e.amount), today);
  const cc = momChange(maintSeries);
  if (cc && cc.pctChange >= 25) {
    flags.push({
      severity: cc.pctChange >= 50 ? 'high' : 'medium', area: 'Maintenance cost',
      text: `Manure, field work and materials rose ${cc.pctChange.toFixed(0)}% in ${fmtMonth(cc.latestMonth)} (${rs(cc.latest)}) against ${fmtMonth(cc.prevMonth)} (${rs(cc.prev)}).`,
    });
  }

  // 6. advances still to come back
  const adv = sum(books.workers, (w) => Math.max(0, w.advanceBalance));
  if (adv > 0.5) flags.push({ severity: adv > 10000 ? 'medium' : 'low', area: 'Worker advances', text: `${rs(adv)} given as advances is still to be taken back from wages.` });

  // 7. next month's leaf
  const kgSeries = full(monthlySeries(books.deliveries, (d) => d.date, (d) => d.net), today);
  const kgForecast = forecastNext(kgSeries);

  flags.sort((a, b) => SEV[a.severity] - SEV[b.severity]);
  return { flags, marginSeries, kgSeries, kgForecast, maintSeries };
}

export function rentalFlags(books) {
  const today = books.today;
  const flags = [];
  const es = books.entries.filter((e) => e.business === 'rental' && (e.meta.pnl === 'income' || e.meta.pnl === 'expense'));
  const income = es.filter((e) => e.meta.pnl === 'income');
  const expense = es.filter((e) => e.meta.pnl === 'expense');

  // 1. net rental income, month on month
  const inS = monthlySeries(income, (e) => e.date, (e) => e.amount);
  const outS = monthlySeries(expense, (e) => e.date, (e) => e.amount);
  const months = [...new Set([...inS, ...outS].map((s) => s.month))].sort();
  const netSeries = full(months.map((month) => ({ month, total: r2((inS.find((s) => s.month === month)?.total || 0) - (outS.find((s) => s.month === month)?.total || 0)) })), today);
  const nc = momChange(netSeries);
  if (nc) {
    flags.push({
      severity: Math.abs(nc.pctChange) >= 25 ? 'high' : 'medium', area: 'Net income',
      text: `Net rental income ${nc.pctChange >= 0 ? 'improved' : 'fell'} ${Math.abs(nc.pctChange).toFixed(0)}% in ${fmtMonth(nc.latestMonth)} (${rs(nc.latest)}) against ${fmtMonth(nc.prevMonth)} (${rs(nc.prev)}).`,
    });
  }

  // 2. a kind of expense well above its own usual month
  const last = netSeries.length ? netSeries[netSeries.length - 1].month : null;
  const byCat = new Map();
  expense.forEach((e) => { const c = e.category || e.cat; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(e); });
  byCat.forEach((list, cat) => {
    const s = monthlySeries(list, (e) => e.date, (e) => e.amount).filter((x) => x.month <= (last || ''));
    if (s.length < 3 || !last) return;
    const now = s.find((x) => x.month === last);
    if (!now) return;
    const before = s.filter((x) => x.month !== last);
    const avg = sum(before, (x) => x.total) / before.length;
    if (avg > 0 && now.total > avg * 1.4) {
      flags.push({ severity: now.total > avg * 2 ? 'high' : 'medium', area: 'Expense', text: `${cat} in ${fmtMonth(last)} (${rs(now.total)}) is well above its usual month (${rs(avg)}).` });
    }
  });

  // 3. a property doing much worse than the others
  const propStats = books.properties.filter((p) => p.kind === 'rental').map((p) => {
    const mine = es.filter((e) => e.propertyId === p.id || books.tenancyById.get(e.tenancyId)?.propertyId === p.id);
    const inc = sum(mine.filter((e) => e.meta.pnl === 'income'), (e) => e.amount);
    const exp = sum(mine.filter((e) => e.meta.pnl === 'expense'), (e) => e.amount);
    return { id: p.id, name: p.name, income: inc, expense: exp, net: r2(inc - exp) };
  }).filter((p) => p.income || p.expense);
  findOutliers(propStats, (p) => p.net, (p) => p.name, 1.2).filter((o) => o.deviation < 0).forEach((o) => flags.push({
    severity: 'medium', area: 'Property', text: `${o.label} is doing worse than your other properties (net ${rs(o.value)} so far). Worth reviewing its costs or rent.`,
  }));

  // 4. rent not received
  books.tenancies.filter((t) => t.isActive && t.balance > 0.5).forEach((t) => flags.push({
    severity: t.unpaidMonths.length > 1 ? 'high' : 'medium', area: 'Rent',
    text: `${t.propertyName}: ${rs(t.balance)} rent not received for ${t.unpaidMonths.map((m) => fmtMonth(m.mk, { year: false })).join(', ')}.`,
  }));

  const netForecast = forecastNext(netSeries);
  flags.sort((a, b) => SEV[a.severity] - SEV[b.severity]);
  return { flags, netSeries, netForecast, propStats };
}
