// Numbers for the charts in Reports → Charts. Everything comes from the books
// (never stored); each function returns plain rows for one chart.
import { monthKey, monthsFrom, inRange, sum, r2, addDays, addMonths, fmtMonth } from './util';

const MAX_MONTHS = 24;

// the months a period covers, trimmed to where there is data and to today
export function chartMonths(books, period) {
  const dates = [...books.deliveries.map((d) => d.date), ...books.entries.map((e) => e.date)].filter(Boolean).sort();
  if (!dates.length) return [];
  const from = period.from > dates[0] ? period.from : dates[0];
  const to = period.to < books.today ? period.to : books.today;
  if (from > to) return [];
  const all = monthsFrom(monthKey(from), monthKey(to));
  return all.slice(-MAX_MONTHS);
}
const monthPeriod = (mk) => ({ from: `${mk}-01`, to: addDays(addMonths(`${mk}-01`, 1), -1) });
const label = (mk) => fmtMonth(mk, { year: false });
const longLabel = (mk) => fmtMonth(mk);

// leaf: net kg, water deduction %, and rain, month by month
export function leafByMonth(books, period) {
  // start at the first month with a harvest in the period, so the chart is not mostly empty
  const first = books.deliveries.filter((d) => inRange(d.date, period)).map((d) => monthKey(d.date)).sort()[0];
  return chartMonths(books, period).filter((mk) => first && mk >= first).map((mk) => {
    const p = monthPeriod(mk);
    const ds = books.deliveries.filter((d) => inRange(d.date, p) && inRange(d.date, period));
    const gross = sum(ds, (d) => d.gross);
    let rain = 0;
    books.rainByDate.forEach((r, date) => { if (inRange(date, p) && inRange(date, period) && r && r.mm != null) rain += Number(r.mm) || 0; });
    return {
      mk, label: label(mk), long: longLabel(mk), days: ds.length,
      net: r2(sum(ds, (d) => d.net)), gross: r2(gross),
      waterPct: gross > 0 ? r2((sum(ds, (d) => d.waterDed) / gross) * 100) : null,
      rain: r2(rain),
    };
  });
}

// money: income and costs, and profit, month by month (business: all / tea / rental / home)
export function moneyByMonth(books, period, business) {
  const biz = business === 'all' ? undefined : business;
  return chartMonths(books, period).map((mk) => {
    const p = monthPeriod(mk);
    const clip = { from: p.from > period.from ? p.from : period.from, to: p.to < period.to ? p.to : period.to };
    const pl = books.pnl(clip, { business: biz });
    // income and costs as in the profit report: deposits, advances and equipment purchases are not
    // income or cost (equipment is spread over its life instead)
    return { mk, label: label(mk), long: longLabel(mk), in: r2(pl.incomeTotal), out: r2(pl.regular + pl.oneTimeTotal + pl.equipShare), profit: pl.profit };
  });
}

// the rate each agent paid, month by month. The three agents with the most kg
// keep their own line; the rest are folded into "Other agents".
export function agentRateByMonth(books, period) {
  const rated = books.deliveries.filter((d) => inRange(d.date, period) && d.value != null && d.net > 0);
  const first = rated.map((d) => monthKey(d.date)).sort()[0];
  const months = chartMonths(books, period).filter((mk) => first && mk >= first);
  const kgBy = new Map();
  rated.forEach((d) => kgBy.set(d.agentId, (kgBy.get(d.agentId) || 0) + d.net));
  const order = [...kgBy.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const top = order.slice(0, 3);
  const groups = top.map((id) => ({ key: id, name: books.nameOf(id) || 'Agent', ids: [id] }));
  if (order.length > 3) groups.push({ key: 'other', name: 'Other agents', ids: order.slice(3) });
  const series = groups.map((g) => ({
    key: g.key, name: g.name,
    values: months.map((mk) => {
      const ds = rated.filter((d) => g.ids.includes(d.agentId) && monthKey(d.date) === mk);
      const kg = sum(ds, (d) => d.net);
      return kg > 0 ? r2(sum(ds, (d) => d.value) / kg) : null;
    }),
  }));
  return { months: months.map((mk) => ({ mk, label: label(mk), long: longLabel(mk) })), series };
}

// one number per field, agent, worker, cost and rental property, largest first
const ranked = (rows) => rows.filter((r) => r.value != null && Math.abs(r.value) > 0.004).sort((a, b) => b.value - a.value);

export function fieldBars(books, period) {
  const rows = books.byField(period).filter((f) => f.fieldId);
  return {
    kgPerAcre: ranked(rows.map((f) => ({ key: f.fieldId, name: f.name, value: f.kgPerAcre }))),
    netKg: ranked(rows.map((f) => ({ key: f.fieldId, name: f.name, value: r2(f.netKg) }))),
    profit: ranked(rows.map((f) => ({ key: f.fieldId, name: f.name, value: r2(f.profit) }))),
  };
}
export function agentBars(books, period) {
  const rows = books.byAgent(period);
  return {
    netKg: ranked(rows.map((a) => ({ key: a.id, name: a.name, value: r2(a.netKg) }))),
    avgRate: ranked(rows.map((a) => ({ key: a.id, name: a.name, value: a.avgRate }))),
    waterPct: ranked(rows.map((a) => ({ key: a.id, name: a.name, value: a.netKg > 0 ? a.waterPct : null }))),
  };
}
export function workerBars(books, period) {
  const rows = books.byWorker(period);
  return {
    netKg: ranked(rows.map((w) => ({ key: w.id, name: w.name, value: r2(w.netKg) }))),
    earned: ranked(rows.map((w) => ({ key: w.id, name: w.name, value: r2(w.earned) }))),
  };
}
export function costBars(books, period, business) {
  const pl = books.pnl(period, { business: business === 'all' ? undefined : business });
  const m = new Map();
  pl.expense.forEach((v, k) => m.set(k, (m.get(k) || 0) + v));
  pl.oneTime.forEach((v, k) => m.set(`${k} (one-time)`, (m.get(`${k} (one-time)`) || 0) + v));
  if (pl.equipShare > 0) m.set('Equipment (spread over its life)', pl.equipShare);
  return ranked([...m.entries()].map(([k, v]) => ({ key: k, name: k, value: r2(v) })));
}
export function rentBars(books, period) {
  const props = books.properties.filter((p) => p.kind === 'rental');
  return ranked(props.map((p) => ({
    key: p.id, name: p.name,
    value: r2(sum(books.entries.filter((e) => e.kind === 'rent' && e.propertyId === p.id && inRange(e.date, period)), (e) => e.amount)),
  })));
}

// Year on year, as the old app's YOY tabs showed it: the last three
// financial years (April to March) side by side, in total and month by month.
// business: all / tea / rental / home. Income and costs are counted as in the
// profit report (deposits, advances and equipment purchases are not income or
// cost; equipment is spread over its life).
const FY_MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
export function yearOnYear(books, business = 'all', count = 3) {
  const biz = business === 'all' ? undefined : business;
  const today = books.today;
  const y0 = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) >= 4 ? 0 : 1);
  const years = [];
  for (let k = count - 1; k >= 0; k--) {
    const start = y0 - k;
    const from = `${start}-04-01`;
    const end = `${start + 1}-03-31`;
    const to = end < today ? end : today;
    const label = `${start}-${String(start + 1).slice(2)}`;
    const pl = books.pnl({ from, to }, { business: biz });
    const ds = books.deliveries.filter((d) => inRange(d.date, { from, to }));
    const months = FY_MONTHS.map((m, i) => {
      const mk = `${i < 9 ? start : start + 1}-${String(((i + 3) % 12) + 1).padStart(2, '0')}`;
      if (mk > monthKey(today)) return { mk, income: null, costs: null, profit: null, kg: null };
      const mp = monthPeriod(mk);
      const p = books.pnl(mp, { business: biz });
      return { mk, income: r2(p.incomeTotal), costs: r2(p.regular + p.oneTimeTotal + p.equipShare), profit: p.profit, kg: r2(sum(ds.filter((d) => inRange(d.date, mp)), (d) => d.net)) };
    });
    years.push({
      label, from, to, partial: to < end,
      income: r2(pl.incomeTotal), costs: r2(pl.regular + pl.oneTimeTotal + pl.equipShare), profit: pl.profit,
      kg: r2(sum(ds, (d) => d.net)), byCat: [...pl.income.entries(), ...[...pl.expense.entries()].map(([c, v]) => [c, -v])],
      months,
    });
  }
  const change = (now, was) => (was ? r2(((now - was) / Math.abs(was)) * 100) : null);
  years.forEach((y, i) => { if (i) { const p = years[i - 1]; y.vs = { income: change(y.income, p.income), costs: change(y.costs, p.costs), profit: change(y.profit, p.profit), kg: change(y.kg, p.kg) }; } });
  return { years, monthNames: FY_MONTHS };
}
