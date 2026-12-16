// "The workers are asking for a higher rate per kg. What would that cost, and
// what else could we offer?" Every answer is worked out from the harvests
// actually recorded in the chosen period: each worker's net kg on each day,
// the rate they were paid, and what the agent paid for that delivery.
import { sum, r2, inRange, daysBetween, monthKey, groupBy, fmtMonth } from './util';

const MIN_DAYS = 30;

export function wageWhatIf(books, period, opts = {}) {
  const dels = new Map(books.deliveries.map((d) => [d.id, d]));
  // per-kg rows only: day-wage work is not affected by a per-kg rate
  const rows = books.deliveries.filter((d) => inRange(d.date, period))
    .flatMap((d) => d.workers.filter((w) => w.kgRate > 0 && w.netKg > 0).map((w) => ({ ...w, date: d.date, deliveryId: d.id })));
  if (!rows.length) return null;

  const kg = r2(sum(rows, (r) => r.netKg));
  const wagesNow = r2(sum(rows, (r) => r.kgWage));
  const avgRate = r2(wagesNow / kg);
  const rateCounts = new Map();
  rows.forEach((r) => rateCounts.set(r.kgRate, (rateCounts.get(r.kgRate) || 0) + r.netKg));
  const usualRate = [...rateCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const asked = opts.rate > 0 ? opts.rate : usualRate + 1;
  // starting points taken from the records themselves: a typical day's kg for one worker,
  // and the number of harvest days a worker usually has in a month
  const median = (xs) => { const a = xs.slice().sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] : 0; };
  const dayKgs = [...groupBy(rows, (r) => `${r.workerId}|${r.date}`).values()].map((l) => sum(l, (r) => r.netKg));
  const monthDays = [...groupBy(rows, (r) => `${r.workerId}|${monthKey(r.date)}`).values()].map((l) => new Set(l.map((r) => r.date)).size);
  const typicalDayKg = Math.max(5, Math.round(median(dayKgs) / 5) * 5);
  const typicalDays = Math.max(1, median(monthDays));
  const threshold = opts.threshold > 0 ? opts.threshold : typicalDayKg;
  const bonus = opts.bonus >= 0 && opts.bonus !== '' && opts.bonus != null ? Number(opts.bonus) : 300;
  const minDays = opts.minDays > 0 ? opts.minDays : typicalDays;

  // what the agents paid, on the deliveries these rows came from
  const rated = [...new Set(rows.map((r) => r.deliveryId))].map((id) => dels.get(id)).filter((d) => d && d.value != null);
  const agentKg = sum(rated, (d) => d.net);
  const agentAvg = agentKg > 0 ? r2(sum(rated, (d) => d.value) / agentKg) : null;

  // how much of a year this period stands for, so costs can be shown per year
  const first = rows.map((r) => r.date).sort()[0];
  const from = period.from > first ? period.from : first;
  const to = period.to < books.today ? period.to : books.today;
  const days = Math.max(MIN_DAYS, daysBetween(from, to) + 1);
  const perYear = 365 / days;
  const workers = new Set(rows.map((r) => r.workerId)).size;
  const profit = books.pnl(period, { business: 'tea' }).profit;

  const pay = (r, rate) => Math.round(r.netKg * Math.max(rate, r.kgRate));
  const total = (fn) => r2(sum(rows, fn));
  const scenario = (key, title, gets, newTotal, note) => {
    const extra = r2(newTotal - wagesNow);
    return {
      key, title, gets, newTotal, extra, nobody: extra <= 0.5,
      note: extra <= 0.5 ? `No one would have earned this in the period. ${note}` : note,
      extraYear: Math.round(extra * perYear),
      perWorkerMonth: workers ? Math.round((extra * perYear) / 12 / workers) : 0,
      avgRate: r2(newTotal / kg),
      share: agentAvg ? r2((newTotal / kg / agentAvg) * 100) : null,
      profitAfter: r2(profit - extra),
    };
  };

  // 1. say yes
  const yes = scenario('yes', `Say yes to ₹${asked}`, `₹${asked} a kg on every kg`, total((r) => pay(r, asked)), 'What they asked for.');

  // 2. meet halfway
  const half = r2(Math.round(((usualRate + asked) / 2) * 4) / 4);
  const halfway = scenario('half', `Meet halfway at ₹${half}`, `₹${half} a kg on every kg`, total((r) => pay(r, half)), 'A raise now, with room to go further later.');

  // 3. clean leaf: the asked rate on days a worker's deduction was at or below the farm's average
  const grossAll = sum(rows, (r) => r.grossKg);
  const farmDedPct = grossAll > 0 ? r2(((grossAll - kg) / grossAll) * 100) : 0;
  const isClean = (r) => r.grossKg > 0 && ((r.grossKg - r.netKg) / r.grossKg) * 100 <= farmDedPct + 0.001;
  const cleanShare = r2((sum(rows.filter(isClean), (r) => r.netKg) / kg) * 100);
  const clean = scenario('clean', `₹${asked} for clean leaf`, `₹${asked} on days their deduction was at or below the farm's ${farmDedPct.toFixed(1)}%`,
    total((r) => (isClean(r) ? pay(r, asked) : r.kgWage)), `Pays for less water and stalks. ${Math.round(cleanShare)}% of the kg would have qualified.`);

  // 4. above a daily target: the usual rate up to the target, the asked rate beyond it
  const byWorkerDay = groupBy(rows, (r) => `${r.workerId}|${r.date}`);
  let aboveTotal = 0;
  let aboveKg = 0;
  byWorkerDay.forEach((list) => {
    const dayKg = sum(list, (r) => r.netKg);
    const over = Math.max(0, dayKg - threshold);
    aboveKg += over;
    const now = sum(list, (r) => r.kgWage);
    const rateNow = now / dayKg;
    aboveTotal += Math.round(now + over * Math.max(0, asked - rateNow));
  });
  const above = scenario('above', `₹${asked} above ${threshold} kg a day`, `Usual rate for the first ${threshold} kg a day, ₹${asked} for every kg after that`,
    r2(aboveTotal), `Rewards the days they pick more. ${Math.round((aboveKg / kg) * 100)}% of the kg were above ${threshold} kg a day.`);

  // 5. busy months: the asked rate in the busiest third of the months (by kg)
  const byMonth = groupBy(rows, (r) => monthKey(r.date));
  const monthsByKg = [...byMonth.entries()].map(([mk, list]) => [mk, sum(list, (r) => r.netKg)]).sort((a, b) => b[1] - a[1]);
  const peak = new Set(monthsByKg.slice(0, Math.max(1, Math.round(monthsByKg.length / 3))).map(([mk]) => mk));
  const peakNames = [...peak].sort().map((mk) => fmtMonth(mk, { year: false })).join(', ');
  const busy = scenario('peak', `₹${asked} in the busy months`, `₹${asked} in ${peakNames}; the usual rate in the other months`,
    total((r) => (peak.has(monthKey(r.date)) ? pay(r, asked) : r.kgWage)), 'Pays more when you need every picker; costs less in the quiet months.');

  // 6. keep the rate, add a monthly attendance bonus
  let bonusTotal = 0;
  const byWorkerMonth = groupBy(rows, (r) => `${r.workerId}|${monthKey(r.date)}`);
  byWorkerMonth.forEach((list) => { if (new Set(list.map((r) => r.date)).size >= minDays) bonusTotal += bonus; });
  const attend = scenario('bonus', `₹${usualRate} plus ₹${bonus} a month for regular work`, `The usual rate, and ₹${bonus} in any month they pick on ${minDays} days or more`,
    r2(wagesNow + bonusTotal), 'Rewards turning up, not just kg.');

  // 7. linked to the agent's price: the asked rate on deliveries where the agent paid at least the usual average
  const goodPrice = (r) => { const d = dels.get(r.deliveryId); return agentAvg != null && d && d.rate != null && d.rate >= agentAvg; };
  const linked = agentAvg == null ? null : scenario('agent', `₹${asked} when the agent pays ₹${agentAvg.toFixed(2)} or more`, `₹${asked} on leaf the agent paid at least ₹${agentAvg.toFixed(2)} a kg for; the usual rate otherwise`,
    total((r) => (goodPrice(r) ? pay(r, asked) : r.kgWage)), 'Shares the good prices with them; you are not stuck with it when prices drop.');

  // per worker, if you say yes
  const perWorker = [...groupBy(rows, (r) => r.workerId).entries()].map(([id, list]) => {
    const wk = sum(list, (r) => r.netKg);
    const now = sum(list, (r) => r.kgWage);
    const then = sum(list, (r) => pay(r, asked));
    const workDays = new Set(list.map((r) => r.date)).size;
    return { id, name: books.nameOf(id) || 'Worker', kg: r2(wk), days: workDays, kgPerDay: r2(wk / workDays), now: r2(now), then: r2(then), extraMonth: Math.round(((then - now) * perYear) / 12) };
  }).sort((a, b) => b.kg - a.kg);

  return {
    period: { from, to, days }, perYear, kg, wagesNow, avgRate, usualRate, asked, threshold, bonus, minDays, typicalDayKg, typicalDays,
    agentAvg, share: agentAvg ? r2((avgRate / agentAvg) * 100) : null, workers, profit,
    // how much more a kg the agents would have to pay for "yes" to cost nothing
    agentRiseNeeded: agentKg > 0 ? r2(yes.extra / kg) : null,
    yes, perWorker,
    options: [yes, halfway, clean, above, busy, attend, linked].filter(Boolean),
  };
}
