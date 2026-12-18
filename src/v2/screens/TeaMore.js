// Tea tabs laid out like the old app's Tea page: Dashboard, Advances,
// Maintenance, Analytics, Weather, Field leases. Every figure comes from the books.
import React, { useMemo } from 'react';
import { useData } from '../data/DataContext';
import { Card, Row, Tag, Money, Table, Muted, useWide, go, href } from '../ui/kit';
import { usePeriod, PeriodPicker } from '../ui/Period';
import { inr, inRange, sum, fmtDate, r2 } from '../core/util';
import { WORK_LABEL } from '../core/books';
import { leafByMonth, rateBreakdown } from '../core/analytics';
import { ChartCard, Columns, SERIES } from '../ui/Charts';
import { Kpi, Kpis, Breakdown, pct } from '../ui/Summary';
import { ChartsTab } from './Reports';

const rs = (v) => inr(Math.round(v || 0));

// ── Dashboard (old Tea → Dashboard) ───────────────────────────────────────
export function TeaDashboard() {
  const { books, today } = useData();
  const ps = usePeriod(today, 'month');
  const period = ps.period;
  const d = useMemo(() => {
    const p = books.pnl(period, { business: 'tea' });
    const ds = books.deliveries.filter((x) => inRange(x.date, period));
    const rated = ds.filter((x) => x.value != null);
    const ratedKg = sum(rated, (x) => x.net);
    const avgRate = ratedKg > 0 ? sum(rated, (x) => x.value) / ratedKg : (books.agents.find((a) => a.avgRate)?.avgRate || 0);
    const fields = books.byField(period).filter((f) => f.fieldId);
    const agents = books.agents.map((a) => {
      const mine = ds.filter((x) => x.agentId === a.id);
      const lostKg = sum(mine, (x) => x.waterDed + x.bagDed);
      const rate = sum(mine.filter((x) => x.value != null), (x) => x.net) > 0 ? sum(mine.filter((x) => x.value != null), (x) => x.value) / sum(mine.filter((x) => x.value != null), (x) => x.net) : avgRate;
      return { id: a.id, name: a.name, lostKg, lost: r2(lostKg * rate) };
    }).filter((a) => a.lostKg > 0).sort((a, b) => b.lost - a.lost);
    return { p, ds, avgRate, fields, agents };
  }, [books, period]);
  const { p, ds } = d;
  const leaseIn = (p.income.get('Field lease') || 0);
  const revenue = p.incomeTotal;
  const wages = p.expense.get('Worker wages') || 0;
  const expenses = p.regular + p.oneTimeTotal + p.equipShare;
  const maint = [
    ...[...p.expense.entries()].filter(([c]) => c !== 'Worker wages'),
    ...[...p.oneTime.entries()].map(([c, v]) => [`${c} (one-time)`, v]),
    ...(p.equipShare > 0 ? [['Equipment, share of its price', p.equipShare]] : []),
  ].sort((a, b) => b[1] - a[1]);
  const maintTotal = sum(maint, ([, v]) => v);
  const net = p.profit;
  const kgs = sum(ds, (x) => x.net);
  const water = sum(ds, (x) => x.waterDed);
  const bags = sum(ds, (x) => x.bagDed);
  const unratedKg = sum(books.agents, (a) => a.unratedKg);
  const wagesDue = sum(books.workers.filter((w) => w.due > 0.5), (w) => w.due);
  const leases = books.leases.filter((l) => l.start <= period.to && l.end >= period.from);
  return (
    <>
      <PeriodPicker state={ps} />
      {unratedKg > 0 && (
        <a className="v2-warn" href={href('/tea/payments')}><span aria-hidden="true">⏳</span><span><strong>{unratedKg.toFixed(1)} kg is waiting for the agent's rate.</strong> Revenue will go up once the agent pays and the rate is entered (Tea → Payments).</span></a>
      )}
      {wagesDue > 0.5 && (
        <a className="v2-warn" href={href('/tea/payments')}><span aria-hidden="true">⚠️</span><span><strong>Unpaid wages: {rs(wagesDue)}</strong> · earned in this period {rs(sum(ds, (x) => x.wages))}</span></a>
      )}
      <Kpis>
        <Kpi kind="in" label="Revenue" value={rs(revenue)} sub={period.label} tone="g" />
        <Kpi kind="out" label="Total expenses" value={rs(expenses)} sub="Wages + maintenance" />
        <Kpi kind="net" label="Net profit" value={rs(net)} tone={net >= 0 ? 'g' : 'r'} sub={revenue > 0 ? `${pct(net, revenue)} margin` : '—'} />
        <Kpi kind="gold" label="Field lease revenue" value={rs(leaseIn)} sub={`${leases.length} ${leases.length === 1 ? 'lease' : 'leases'}`} />
        <Kpi label="Net kg sold" value={`${kgs.toFixed(1)} kg`} sub={`${ds.length} ${ds.length === 1 ? 'harvest' : 'harvests'}`} />
      </Kpis>

      <div className="v2-fields">
        {d.fields.map((f) => (
          <a key={f.fieldId} className="v2-fieldc" href={href('/field/' + f.fieldId)}>
            <div className="v2-fieldc-n">{f.name}</div>
            <div className="v2-muted">{f.acres ? `${f.acres} acres` : 'Acres not set'}{books.activeLeaseOn(f.fieldId, today) ? ' · leased out' : ''}</div>
            <div className="v2-fieldc-g">
              <div><strong>{f.netKg.toFixed(1)}</strong><span>Net kg</span></div>
              <div><strong>{f.kgPerAcre != null ? f.kgPerAcre.toFixed(1) : '—'}</strong><span>Kg / acre</span></div>
              <div><strong>{f.acres && f.income ? rs(f.income / f.acres) : '—'}</strong><span>Rev / acre</span></div>
            </div>
          </a>
        ))}
      </div>

      <div className="v2-two">
        <Card title="Expense breakdown">
          <Muted>{period.label}</Muted>
          <Breakdown kind="red" total={expenses} rows={wages > 0 ? [['Worker wages', wages, `${pct(wages, expenses)} of total expenses`]] : []} empty="No wages in this period." />
          {maint.length > 0
            ? <Breakdown title={`Maintenance — ${rs(maintTotal)} total`} total={maintTotal} rows={maint} />
            : <Muted>No maintenance costs this period.</Muted>}
          <div className="v2-brk-f"><span>Total expenses</span><span className="v2-num">{rs(expenses)}</span></div>
        </Card>
        <Card title="Deduction leakage by agent">
          <Muted>Leaf lost to water and bag deductions, valued at the rate paid</Muted>
          <div className="v2-tiles" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <div className="v2-tile"><span className="v2-tile-l">Water deducted</span><span className="v2-tile-v">{water.toFixed(1)} kg</span><span className="v2-muted">{rs(water * d.avgRate)} est. lost</span></div>
            <div className="v2-tile"><span className="v2-tile-l">Bags deducted</span><span className="v2-tile-v">{bags.toFixed(1)} kg</span><span className="v2-muted">{rs(bags * d.avgRate)} est. lost</span></div>
          </div>
          <Breakdown kind="blue" rows={d.agents.map((a) => [a.name, a.lost, `${a.lostKg.toFixed(1)} kg`])} empty="No deductions in this period." />
          <div className="v2-brk">
            <div className="v2-brk-h"><span>Revenue</span><strong className="v2-num v2-green">{rs(revenue)}</strong></div>
            <div className="v2-brk-h"><span>Expenses</span><strong className="v2-num">{rs(expenses)}</strong></div>
            <div className="v2-brk-h"><span>Net profit</span><strong className={'v2-num ' + (net >= 0 ? 'v2-green' : 'v2-red')}>{rs(net)}</strong></div>
          </div>
        </Card>
      </div>
      <Muted>Revenue is money from agents and field leases in the period; leaf still waiting for a rate is not counted until it is paid for.</Muted>
    </>
  );
}

// ── Advances (old Tea → Advances) ────────────────────────────────────────
export function Advances() {
  const { books, today, can } = useData();
  const wide = useWide();
  const ps = usePeriod(today, 'all');
  const workers = books.workers.filter((w) => w.advanceGiven > 0 || w.advanceBalance > 0.5);
  const rows = books.entries.filter((e) => inRange(e.date, ps.period) && (e.kind === 'advance' || e.kind === 'advance_recovery' || (e.kind === 'wages' && Number(e.advanceRecovered) > 0)))
    .slice().sort((a, b) => b.date.localeCompare(a.date));
  const open = (e) => { if (can.write) go('/pay', { entry: e.id, from: 'tea' }); };
  const given = (e) => (e.kind === 'advance' ? e.amount : 0);
  const back = (e) => (e.kind === 'advance_recovery' ? (Number(e.advanceRecovered) || e.amount) : e.kind === 'wages' ? Number(e.advanceRecovered) || 0 : 0);
  return (
    <>
      <Kpis>
        <Kpi kind="out" label="Advances given" value={rs(sum(books.workers, (w) => w.advanceGiven))} sub="All time" />
        <Kpi kind="in" label="Taken back from wages" value={rs(sum(books.workers, (w) => w.advanceRecovered))} sub="All time" />
        <Kpi kind="net" label="Still to come back" value={rs(sum(books.workers, (w) => Math.max(0, w.advanceBalance)))} sub={`${workers.filter((w) => w.advanceBalance > 0.5).length} workers`} />
      </Kpis>
      {can.write && <div><a className="v2-btn sm" href={href('/pay', { type: 'worker', kind: 'advance', from: 'tea' })}>+ Give an advance</a></div>}
      <Card title="By worker">
        <Table head={['Worker', { label: 'Given', r: 1 }, { label: 'Taken back', r: 1 }, { label: 'Still owed', r: 1 }]} empty="No advances given."
          rows={workers.map((w) => ({ key: w.id, cells: [w.name, inr(w.advanceGiven), inr(w.advanceRecovered), w.advanceBalance > 0.5 ? <Tag>{inr(w.advanceBalance)}</Tag> : <Tag kind="g">Cleared</Tag>] }))}
          foot={['Total', inr(sum(workers, (w) => w.advanceGiven)), inr(sum(workers, (w) => w.advanceRecovered)), inr(sum(workers, (w) => w.advanceBalance))]}
          onRow={(r) => go('/worker/' + r.key)} />
        <Muted>Advances are taken back when wages are paid (the wage payment asks how much to keep back).</Muted>
      </Card>
      <PeriodPicker state={ps} />
      <Card title={`Advance log · ${ps.period.label}`}>
        {wide ? (
          <Table head={['Date', 'Worker', 'What', { label: 'Given', r: 1 }, { label: 'Taken back', r: 1 }, 'How', 'Handled by', 'Note']} empty="No advances in this period."
            onRow={can.write ? (r) => open(r.e) : undefined}
            rows={rows.map((e) => ({ key: e.id, e, cells: [fmtDate(e.date, { year: false, dow: true }), e.party, e.kind === 'advance' ? 'Advance given' : 'Taken back from wages', given(e) ? inr(given(e)) : '', back(e) ? inr(back(e)) : '', e.kind === 'advance' ? (e.mode || '') : '', e.by || '', e.note || ''] }))}
            foot={['Total', `${rows.length} entries`, '', inr(sum(rows, given)), inr(sum(rows, back)), '', '', '']} />
        ) : (<>
          {rows.length === 0 && <Muted>No advances in this period.</Muted>}
          {rows.map((e) => <Row key={e.id} top onClick={can.write ? () => open(e) : undefined} left={<><strong>{e.party}</strong> · {e.kind === 'advance' ? 'advance given' : 'taken back from wages'}</>} sub={[fmtDate(e.date, { year: false, dow: true }), e.by, e.note].filter(Boolean).join(' · ')} right={<span className={e.kind === 'advance' ? '' : 'v2-green'} style={{ fontWeight: 600 }}>{inr(given(e) || back(e))}</span>} />)}
        </>)}
      </Card>
    </>
  );
}

// ── Maintenance (old Tea → Maintenance): field work, manure, equipment ────
export function Maintenance({ manure, equipment }) {
  const { books, today, can } = useData();
  const wide = useWide();
  const ps = usePeriod(today, 'year');
  const rows = books.work.filter((w) => inRange(w.date, ps.period)).slice().reverse();
  const byType = new Map();
  rows.forEach((w) => byType.set(w.typeLabel, (byType.get(w.typeLabel) || 0) + (w.fieldCost || 0)));
  const total = sum(rows, (w) => w.fieldCost || 0);
  return (
    <>
      {can.harvest && (
        <Card title="Log field work">
          <div className="v2-cols">
            {books.fields.map((f) => <a key={f.id} className="v2-btn sec sm" href={href('/field/' + f.id + '/work', { add: 1 })}>+ {f.name}</a>)}
            {can.harvest && <a className="v2-btn sm" href={href('/apply')}>+ Manure on several fields</a>}
          </div>
          {books.fields.length === 0 && <Muted>Add a field first (Admin → Fields, workers and agents).</Muted>}
        </Card>
      )}
      <PeriodPicker state={ps} />
      {can.money && (
        <div className="v2-two">
          <Card title="Maintenance by task">
            <Breakdown total={total} rows={[...byType.entries()].sort((a, b) => b[1] - a[1])} empty="No field work in this period." />
            <div className="v2-brk-f"><span>Total</span><span className="v2-num">{rs(total)}</span></div>
          </Card>
          <Card title="By field">
            <Breakdown kind="green" rows={books.fields.map((f) => [f.name, sum(rows.filter((w) => w.fieldId === f.id), (w) => w.fieldCost || 0)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])} empty="No field work in this period." />
          </Card>
        </div>
      )}
      <Card title={`Field work log · ${ps.period.label}`}>
        {wide ? (
          <Table head={['Date', 'Field', 'Work', 'What was used', ...(can.money ? [{ label: 'Cost', r: 1 }] : []), 'Note']} empty="No field work in this period."
            onRow={can.harvest ? (r) => go('/field/' + r.w.fieldId + '/work', { edit: r.w.id }) : undefined}
            rows={rows.map((w) => ({ key: w.id, w, cells: [fmtDate(w.date, { year: false, dow: true }), w.fieldName, w.typeLabel + (w.byLessee ? ' (by lessee)' : ''), (w.items || []).map((it) => `${it.name || 'item'} ${it.qty}`).join(', '), ...(can.money ? [rs(w.fieldCost)] : []), w.note || ''] }))}
            foot={can.money ? ['Total', `${rows.length} jobs`, '', '', rs(total), ''] : undefined} />
        ) : (<>
          {rows.length === 0 && <Muted>No field work in this period.</Muted>}
          {rows.map((w) => <Row key={w.id} top onClick={can.harvest ? () => go('/field/' + w.fieldId + '/work', { edit: w.id }) : undefined} left={<><strong>{w.typeLabel}</strong> · {w.fieldName}</>} sub={[fmtDate(w.date, { year: false, dow: true }), (w.items || []).map((it) => `${it.name || 'item'} ${it.qty}`).join(', '), w.note].filter(Boolean).join(' · ')} right={can.money ? <Money v={w.fieldCost} /> : null} />)}
        </>)}
        <Muted>Work types: {Object.values(WORK_LABEL).join(', ')}. Manure taken from stock is counted at what it cost.</Muted>
      </Card>
      {manure}
      {equipment}
    </>
  );
}

// ── Analytics (old Tea → Analytics): the tea charts ───────────────────────
export function TeaAnalytics() {
  const { today } = useData();
  const ps = usePeriod(today, 'year');
  return (<><PeriodPicker state={ps} /><RateBreakdown period={ps.period} /><ChartsTab period={ps.period} teaOnly /></>);
}

// Where the agent's price per kg goes: deductions, wages, upkeep, and what is kept.
const perKg = (v) => `₹${(v || 0).toFixed(2)}`;
function RateBreakdown({ period }) {
  const { books } = useData();
  const r = useMemo(() => rateBreakdown(books, period), [books, period]);
  const title = 'Where each kg\'s price goes';
  if (!r) return <Card title={title}><Muted>No harvest in this period.</Muted></Card>;
  if (r.agentRate == null) return <Card title={title}><Muted>No agent has paid for the leaf of this period yet, so the rate is not known. It shows once an agent payment with a rate is entered.</Muted></Card>;
  const minus = (v) => `− ${perKg(v)}`;
  const total = (x) => `${inr(Math.round(x.amount))} in this period`;
  const kept = r.keepPerKg;
  // one bar: the price before deductions, split into where it went
  const parts = [
    ['Deductions', r.dedPerKg, '#C9932E'], ['Wages', r.wagesPerKg, SERIES[1]], ['Upkeep', r.upkeepPerKg, '#9AA59D'], ['Kept', Math.max(0, kept), SERIES[0]],
  ].filter((x) => x[1] > 0);
  const whole = sum(parts, (x) => x[1]);
  return (
    <Card title={title}>
      <div className="v2-muted v2-ct-sub">Per kg the agent paid for · {r.netKg.toLocaleString('en-IN')} kg paid for, out of {r.grossKg.toLocaleString('en-IN')} kg weighed</div>
      {whole > 0 && (
        <div className="v2-kgbar" role="img" aria-label={parts.map((x) => `${x[0]} ${perKg(x[1])}`).join(', ')}>
          {parts.map(([l, v, c]) => <span key={l} style={{ width: `${(v / whole) * 100}%`, background: c }} title={`${l} ${perKg(v)} a kg`} />)}
        </div>
      )}
      {whole > 0 && <div className="v2-kgkey">{parts.map(([l, v, c]) => <span key={l}><i style={{ background: c }} />{l} {perKg(v)}</span>)}</div>}
      <Row left={<strong>Rate before deductions</strong>} sub="What the agent's price comes to on every kg weighed" right={<strong>{perKg(r.beforeDed)}</strong>} />
      {r.ded.map((x) => <Row key={x.key} left={`${x.label} (${x.kg.toLocaleString('en-IN')} kg)`} sub={total(x)} right={<span className="v2-red">{minus(x.perKg)}</span>} />)}
      <Row left={<strong>Agent rate, average</strong>} sub={r.dedPerKg > 0 ? `The deductions cost you ${perKg(r.dedPerKg)} a kg` : 'No deductions'} right={<strong>{perKg(r.agentRate)}</strong>} />
      {r.costs.map((x) => <Row key={x.key} left={x.label} sub={total(x)} right={<span className="v2-red">{minus(x.perKg)}</span>} />)}
      <Row left={<strong>Net average rate (what you keep)</strong>} sub={`${inr(Math.round(r.keep))} in this period`} right={<strong className={kept >= 0 ? 'v2-green' : 'v2-red'}>{perKg(kept)}</strong>} />
      <Muted>Wages {perKg(r.wagesPerKg)} and upkeep {perKg(r.upkeepPerKg)} a kg. Leaf value and wages are from the harvests in this period; upkeep is the tea costs paid in this period (manure, field work, transport, repairs, equipment spread over its life).{r.unratedKg > 0 ? ` ${r.unratedKg.toLocaleString('en-IN')} kg is not priced yet and is counted at the average agent rate.` : ''}</Muted>
    </Card>
  );
}

// ── Weather (old Tea → Weather): rain against leaf ────────────────────────
export function Weather() {
  const { books, today } = useData();
  const ps = usePeriod(today, 'year');
  const months = useMemo(() => leafByMonth(books, ps.period), [books, ps.period]);
  const days = useMemo(() => {
    const out = [];
    books.rainByDate.forEach((r, date) => { if (inRange(date, ps.period) && r && r.mm != null) out.push({ date, mm: Number(r.mm) || 0 }); });
    return out.sort((a, b) => b.date.localeCompare(a.date));
  }, [books, ps.period]);
  const kgOn = (date) => sum(books.deliveries.filter((d) => d.date === date), (d) => d.net);
  const mm = (v) => `${Math.round(v)} mm`;
  return (
    <>
      <PeriodPicker state={ps} />
      <Kpis>
        <Kpi label="Rain in the period" value={mm(sum(days, (d) => d.mm))} sub={`${days.filter((d) => d.mm > 0).length} rainy days recorded`} />
        <Kpi label="Wettest day" value={days.length ? mm(Math.max(...days.map((d) => d.mm))) : '—'} sub={days.length ? fmtDate(days.reduce((a, b) => (b.mm > a.mm ? b : a)).date) : ''} />
        <Kpi label="Water deducted" value={(() => { const g = sum(months, (m) => m.gross); const w = sum(books.deliveries.filter((d) => inRange(d.date, ps.period)), (d) => d.waterDed); return g ? `${((w / g) * 100).toFixed(1)}%` : '—'; })()} sub="of the weight picked" />
      </Kpis>
      <div className="v2-two">
        <ChartCard title="Rain and leaf, by month" empty={months.length ? null : 'Nothing recorded in this period.'}
          table={{ head: ['Month', { label: 'Rain', r: 1 }, { label: 'Net kg', r: 1 }, { label: 'Water deducted', r: 1 }], rows: months.map((m) => [m.long, mm(m.rain), `${m.net.toFixed(1)} kg`, m.waterPct == null ? '—' : `${m.waterPct.toFixed(1)}%`]) }}>
          <Columns rows={months} format={mm} series={[{ key: 'rain', name: 'Rain', color: SERIES[0], get: (r) => r.rain }]} />
        </ChartCard>
        <ChartCard title="Net leaf, by month" empty={months.length ? null : 'Nothing recorded in this period.'}
          table={{ head: ['Month', { label: 'Net kg', r: 1 }], rows: months.map((m) => [m.long, `${m.net.toFixed(1)} kg`]) }}>
          <Columns rows={months} format={(v) => `${Math.round(v)} kg`} series={[{ key: 'net', name: 'Net kg', color: SERIES[2], get: (r) => r.net }]} />
        </ChartCard>
      </div>
      <Card title="Rain log">
        <Table head={['Date', { label: 'Rain', r: 1 }, { label: 'Leaf that day', r: 1 }]} empty="No rain recorded in this period. Rain is filled in on the harvest form, or by itself when a field has its location set (Admin → Fields)."
          rows={days.slice(0, 60).map((d) => ({ key: d.date, cells: [fmtDate(d.date, { dow: true }), mm(d.mm), kgOn(d.date) ? `${kgOn(d.date).toFixed(1)} kg` : ''] }))} />
        {days.length > 60 && <Muted>Showing the latest 60 of {days.length} days. Choose a shorter period to see the rest.</Muted>}
      </Card>
    </>
  );
}

// ── Field leases (old Tea → Field Leases) ────────────────────────────────
const LEASE_TAG = { active: ['g', 'Running'], upcoming: ['', 'Starts later'], ended: ['n', 'Ended'] };
export function Leases() {
  const { books, can } = useData();
  const ls = books.leases;
  return (
    <>
      <Kpis>
        <Kpi kind="gold" label="Leases running now" value={String(ls.filter((l) => l.status === 'active').length)} sub={`${ls.length} in all`} />
        <Kpi kind="in" label="Received from leases" value={rs(sum(ls, (l) => l.received))} sub="All time" />
        <Kpi kind="out" label="Still to receive" value={rs(sum(ls, (l) => Math.max(0, l.toReceive)))} />
        <Kpi label="Deposits to return" value={rs(sum(ls, (l) => Math.max(0, l.toReturn)))} />
      </Kpis>
      <Card title="Field leases">
        <Table head={['Field', 'Lessee', 'From', 'To', { label: 'Amount', r: 1 }, { label: 'Received', r: 1 }, { label: 'To receive', r: 1 }, 'Status']} empty="No field has been leased."
          onRow={(r) => go('/field/' + r.l.fieldId + '/lease')}
          rows={ls.map((l) => ({ key: l.id, l, cells: [l.fieldName, l.lessee || '', fmtDate(l.start), fmtDate(l.end), inr(l.amount), inr(l.received), l.toReceive > 0.5 ? inr(l.toReceive) : '', <Tag kind={LEASE_TAG[l.status][0]}>{LEASE_TAG[l.status][1]}{l.status === 'active' && l.daysLeft >= 0 ? ` · ${l.daysLeft} days left` : ''}</Tag>] }))}
          foot={['Total', '', '', '', inr(sum(ls, (l) => l.amount)), inr(sum(ls, (l) => l.received)), inr(sum(ls, (l) => Math.max(0, l.toReceive))), '']} />
        <Muted>Tap a lease to open it on its field, where it can be changed and payments recorded.</Muted>
      </Card>
      {can.write && (
        <Card title="Lease out a field">
          <div className="v2-cols">{books.fields.map((f) => <a key={f.id} className="v2-btn sec sm" href={href('/field/' + f.id + '/lease')}>{f.name}</a>)}</div>
        </Card>
      )}
    </>
  );
}
