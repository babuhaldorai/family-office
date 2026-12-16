// Overview: the first screen, laid out like the old app's Overview
// (Dashboard · Reports · Year on year), plus every entry and the to-do list
// one tap away. The dark green header is the Figma design's Home header.
import React, { useMemo } from 'react';
import { useData } from '../data/DataContext';
import { Page, Card, Tabs, Table, Muted, Tag, go, href } from '../ui/kit';
import { usePeriod, PeriodPicker } from '../ui/Period';
import { inr, inRange, sum, fmtDate, addDays } from '../core/util';
import { moneyByMonth } from '../core/analytics';
import { ChartCard, Columns, SERIES } from '../ui/Charts';
import { Kpi, Kpis, Breakdown, Trio, YearOnYear, pct } from '../ui/Summary';
import { HomeHero, TodoBody, GettingStarted } from './Home';
import { ReportsBody, Entries } from './Reports';

const TABS = [['dashboard', 'Dashboard'], ['reports', 'Reports'], ['yoy', 'Year on year'], ['entries', 'All entries'], ['todo', 'To do']];

export default function Overview({ tab, sub, query = {} }) {
  const { can, today, books } = useData();
  const empty = !books.people.length && !books.fields.length && !books.deliveries.length;
  const tabs = can.money ? TABS : TABS.filter(([k]) => k === 'todo');
  const shown = tabs.some(([k]) => k === tab) ? tab : tabs[0][0];
  const ps = usePeriod(today, query.all ? 'all' : 'year');
  return (
    <Page title="Overview" bare>
      <HomeHero title="Overview" sub={can.money ? 'Dashboard · Reports · Year on year' : 'Your estate at a glance.'} />
      {tabs.length > 1 && <Tabs tabs={tabs} value={shown} onChange={(t) => go(t === 'dashboard' ? '/' : '/overview/' + t)} />}
      {!can.money && tab && tab !== 'todo' && tab !== 'dashboard' && <Card><Muted>Reports are not available for your access level.</Muted></Card>}
      {shown === 'dashboard' && (empty ? <GettingStarted /> : <Dashboard />)}
      {shown === 'reports' && <ReportsBody tab={sub} query={query} />}
      {shown === 'yoy' && <YearOnYear segments />}
      {shown === 'entries' && (<><PeriodPicker state={ps} /><Entries period={ps.period} query={query} /></>)}
      {shown === 'todo' && <TodoBody />}
    </Page>
  );
}

const rs = (v) => inr(Math.round(v || 0));
const costRows = (p) => [
  ...[...p.expense.entries()],
  ...[...p.oneTime.entries()].map(([c, v]) => [`${c} (one-time)`, v]),
  ...(p.equipShare > 0 ? [['Equipment, share of its price', p.equipShare]] : []),
].sort((a, b) => b[1] - a[1]);
const costOf = (p) => p.regular + p.oneTimeTotal + p.equipShare;
const byCategory = (es) => {
  const m = new Map();
  es.forEach((e) => { const c = e.category || e.cat; m.set(c, (m.get(c) || 0) + e.amount); });
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

function Dashboard() {
  const { books, today } = useData();
  const ps = usePeriod(today, 'year');
  const period = ps.period;
  const d = useMemo(() => {
    const tea = books.pnl(period, { business: 'tea' });
    const rent = books.pnl(period, { business: 'rental' });
    const home = books.pnl(period, { business: 'home' });
    const all = books.pnl(period);
    const ent = books.entries.filter((e) => inRange(e.date, period) && e.meta.pnl === 'expense');
    return {
      tea, rent, home, all,
      rentCats: byCategory(ent.filter((e) => e.business === 'rental')),
      homeCats: byCategory(ent.filter((e) => e.business === 'home')),
      homeCount: ent.filter((e) => e.business === 'home').length,
      months: moneyByMonth(books, period, 'all'),
    };
  }, [books, period]);
  const weekFrom = addDays(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7));
  const weekKg = sum(books.deliveries.filter((x) => x.date >= weekFrom && x.date <= today), (x) => x.net);
  const unratedKg = sum(books.agents, (a) => a.unratedKg);
  const wagesDue = sum(books.workers.filter((w) => w.due > 0.5), (w) => w.due);
  const teaIn = d.tea.incomeTotal; const teaOut = costOf(d.tea);
  const rentIn = d.rent.incomeTotal; const rentOut = costOf(d.rent);
  const homeOut = costOf(d.home);
  const totalIn = d.all.incomeTotal; const totalOut = costOf(d.all);
  const net = d.all.profit;
  const teaCosts = costRows(d.tea);
  const wages = d.tea.expense.get('Worker wages') || 0;
  const maint = teaCosts.filter(([c]) => c !== 'Worker wages');
  const line = (l, v, cls) => [l, rs(v), cls];
  return (
    <>
      <PeriodPicker state={ps} />
      {unratedKg > 0 && (
        <a className="v2-warn" href={href('/tea/payments')}><span aria-hidden="true">⏳</span><span><strong>Tea revenue is not complete.</strong> {unratedKg.toFixed(1)} kg is waiting for the agent's rate, so it is not counted yet. It is added when the agent pays (Tea → Payments).</span></a>
      )}
      {wagesDue > 0.5 && (
        <a className="v2-warn" href={href('/tea/payments')}><span aria-hidden="true">⚠️</span><span><strong>Unpaid worker wages: {rs(wagesDue)}</strong> · wages earned in this period {rs(wages)}</span></a>
      )}
      <Kpis>
        <Kpi kind="in" label="Total revenue" value={rs(totalIn)} lines={[line('🍃 Tea', teaIn), line('🏠 Rentals', rentIn), ...(d.all.incomeTotal - teaIn - rentIn > 0.5 ? [line('Other', d.all.incomeTotal - teaIn - rentIn)] : [])]} />
        <Kpi kind="out" label="Total expenses" value={rs(totalOut)} lines={[
          ...(wages > 0 ? [line('Tea · wages', wages)] : []),
          ...(teaOut - wages > 0.5 ? [line('Tea · fields and other', teaOut - wages)] : []),
          ...(rentOut > 0 ? [line('Rentals', rentOut)] : []),
          ...(homeOut > 0 ? [line('Homes', homeOut)] : []),
        ]} />
        <Kpi kind="net" label="Net surplus" value={rs(net)} tone={net >= 0 ? 'g' : 'r'} sub={`${net >= 0 ? '▲' : '▼'} ${pct(net, totalIn)} margin`}
          lines={[line('Tea net', teaIn - teaOut, teaIn - teaOut >= 0 ? 'g' : 'r'), line('Rental net', rentIn - rentOut, rentIn - rentOut >= 0 ? 'g' : 'r'), line('Homes spent', homeOut)]} />
      </Kpis>

      <div className="v2-seg">
        <Card title="🍃 Tea Plantation" right={<a className="v2-more" href={href('/tea')}>Open ↗</a>}>
          <Muted>This week: <strong className="v2-green">{weekKg.toFixed(1)} kg</strong></Muted>
          <Trio inc={teaIn} exp={teaOut} />
          <Breakdown title="Expense breakdown" total={teaOut} kind="red" rows={[['Worker wages', wages], ...maint].filter(([, v]) => v > 0)}
            foot={teaIn > 0 && <Muted>Margin: <strong className={teaIn - teaOut >= 0 ? 'v2-green' : 'v2-red'}>{pct(teaIn - teaOut, teaIn)}</strong></Muted>} />
        </Card>
        <Card title="🏠 Rental Homes" right={<a className="v2-more" href={href('/rentals')}>Open ↗</a>}>
          <Trio inc={rentIn} exp={rentOut} />
          {rentOut > 0 && <Breakdown title="Expense breakdown" total={rentOut} kind="blue" rows={d.rentCats.slice(0, 4)}
            foot={rentIn > 0 && <Muted>Margin: <strong className={rentIn - rentOut >= 0 ? 'v2-green' : 'v2-red'}>{pct(rentIn - rentOut, rentIn)}</strong></Muted>} />}
        </Card>
        <Card title="🔧 Home Maintenance" right={<a className="v2-more" href={href('/homes')}>Open ↗</a>}>
          <span className="v2-kpi-l">Total spent</span>
          <strong className="v2-kpi-v">{rs(homeOut)}</strong>
          <Muted>{d.homeCount} {d.homeCount === 1 ? 'entry' : 'entries'} · {period.label}</Muted>
          {homeOut > 0 && <Breakdown title="By category" total={homeOut} rows={d.homeCats.slice(0, 5)}
            foot={totalIn > 0 && <Muted>% of income: <strong>{pct(homeOut, totalIn)}</strong></Muted>} />}
        </Card>
      </div>

      <Card title={`Full breakdown · ${period.label}`}>
        <Table head={['Category', 'Segment', { label: 'Amount', r: 1 }, { label: '% of revenue', r: 1 }]}
          rows={[
            { key: 'hi', cells: [<strong className="v2-green">INCOME</strong>, '', '', ''] },
            ...[...d.all.income.entries()].sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ key: 'i' + c, cells: [c, segOf(books, c), <span className="v2-green">{rs(v)}</span>, pct(v, totalIn)], c })),
            { key: 'it', cells: [<strong>Total income</strong>, '', <strong className="v2-green">{rs(totalIn)}</strong>, '100%'] },
            { key: 'ei', cells: [<strong className="v2-red">EXPENSES</strong>, '', '', ''] },
            ...costRows(d.all).map(([c, v]) => ({ key: 'e' + c, cells: [c, segOf(books, c), rs(v), pct(v, totalIn)], c })),
            { key: 'et', cells: [<strong>Total expenses</strong>, '', <strong>{rs(totalOut)}</strong>, pct(totalOut, totalIn)] },
          ]}
          foot={['Net surplus', '', rs(net), pct(net, totalIn)]}
          onRow={(r) => r.c && go('/overview/entries', { cat: r.c.replace(' (one-time)', '') })} />
        <Muted>Tap a line to see its entries.</Muted>
      </Card>

      <ChartCard title={`Monthly performance · ${period.label}`} empty={d.months.some((m) => m.in || m.out) ? null : 'Nothing recorded in this period.'}
        table={{ head: ['Month', { label: 'Income', r: 1 }, { label: 'Expenses', r: 1 }, { label: 'Net', r: 1 }], rows: d.months.map((m) => [m.long, rs(m.in), rs(m.out), rs(m.profit)]) }}>
        <Columns rows={d.months} format={rs} series={[{ key: 'in', name: 'Income', color: SERIES[0], get: (r) => r.in }, { key: 'out', name: 'Expenses', color: SERIES[1], get: (r) => r.out }]} />
      </ChartCard>
      <Muted>Income and expenses are counted as in the profit report: deposits, advances and equipment purchases are left out, and equipment is spread over the years it lasts. Money actually received and paid is in Reports → Summary.</Muted>
      <div><Tag kind="n">Figures up to {fmtDate(today)}</Tag></div>
    </>
  );
}

// which business a category belongs to, for the breakdown table: taken from the entries themselves
const SEG = { tea: '🍃 Tea', rental: '🏠 Rentals', home: '🔧 Home' };
function segOf(books, cat) {
  const c = cat.replace(' (one-time)', '');
  if (c === 'Equipment, share of its price') return SEG.tea;
  const bs = new Set(books.entries.filter((e) => e.cat === c).map((e) => e.business));
  return bs.size === 1 ? SEG[[...bs][0]] || '' : bs.size > 1 ? 'Several' : '';
}
