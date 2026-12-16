// Rental Homes and Homes & Expenses, laid out like the old app's pages:
// Rentals: Overview · Properties · Tenants · Transactions · Year on year
// Homes:   Overview · Homes · Expenses · By category · Year on year
import React, { useMemo } from 'react';
import { useData } from '../data/DataContext';
import { Page, Card, Tabs, Table, Row, Tag, Muted, useWide, go, href } from '../ui/kit';
import { usePeriod, PeriodPicker } from '../ui/Period';
import { inr, inRange, sum, fmtDate, fmtMonth } from '../core/util';
import { MODE_LABEL } from '../core/books';
import { photoBadge } from '../core/photos';
import { Kpi, Kpis, Breakdown, Trio, YearOnYear, pct } from '../ui/Summary';
import { Properties } from './Property';

const rs = (v) => inr(Math.round(v || 0));
const RENT_TABS = [['overview', 'Overview'], ['properties', 'Properties'], ['tenants', 'Tenants'], ['transactions', 'Transactions'], ['yoy', 'Year on year']];
const HOME_TABS = [['overview', 'Overview'], ['homes', 'Homes'], ['expenses', 'Expenses'], ['categories', 'By category'], ['yoy', 'Year on year']];

const propOf = (books, e) => e.propertyId || books.tenancyById.get(e.tenancyId)?.propertyId || '';
const catOf = (e) => e.category || e.cat;
const byCat = (es) => {
  const m = new Map();
  es.forEach((e) => m.set(catOf(e), (m.get(catOf(e)) || 0) + e.amount));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

export function RentalsPage({ tab }) {
  const { can } = useData();
  const shown = RENT_TABS.some(([k]) => k === tab) ? tab : 'overview';
  return (
    <Page kicker="Rental Homes" title={shown === 'overview' ? 'Rental Homes' : RENT_TABS.find(([k]) => k === shown)[1]}
      right={can.write && <><a className="v2-btn sm" href={href('/pay', { type: 'tenant' })}>+ Rent received</a><a className="v2-btn sec sm" href={href('/pay', { type: 'other', kind: 'rental_expense' })}>+ Expense</a></>}>
      <Tabs tabs={RENT_TABS} value={shown} onChange={(t) => go(t === 'overview' ? '/rentals' : '/rentals/' + t)} />
      {shown === 'overview' && <RentOverview />}
      {shown === 'properties' && <Properties kind="rental" bare />}
      {shown === 'tenants' && <Tenants />}
      {shown === 'transactions' && <Transactions business="rental" />}
      {shown === 'yoy' && <YearOnYear business="rental" />}
    </Page>
  );
}

export function HomesPage({ tab }) {
  const { can } = useData();
  const shown = HOME_TABS.some(([k]) => k === tab) ? tab : 'overview';
  return (
    <Page kicker="Homes & Expenses" title={shown === 'overview' ? 'Home Maintenance' : HOME_TABS.find(([k]) => k === shown)[1]}
      right={can.write && <a className="v2-btn sm" href={href('/pay', { type: 'other', kind: 'home_expense' })}>+ Home expense</a>}>
      <Tabs tabs={HOME_TABS} value={shown} onChange={(t) => go(t === 'overview' ? '/homes' : '/homes/' + t)} />
      {shown === 'overview' && <HomeOverview />}
      {shown === 'homes' && <Properties kind="home" bare />}
      {shown === 'expenses' && <Transactions business="home" />}
      {shown === 'categories' && <Categories />}
      {shown === 'yoy' && <YearOnYear business="home" />}
    </Page>
  );
}

function RentOverview() {
  const { books, today } = useData();
  const ps = usePeriod(today, 'year');
  const period = ps.period;
  const d = useMemo(() => {
    const p = books.pnl(period, { business: 'rental' });
    const es = books.entries.filter((e) => e.business === 'rental' && inRange(e.date, period));
    const props = books.properties.filter((x) => x.kind === 'rental').map((x) => {
      const mine = es.filter((e) => propOf(books, e) === x.id);
      const inc = sum(mine.filter((e) => e.meta.pnl === 'income'), (e) => e.amount);
      const exp = sum(mine.filter((e) => e.meta.pnl === 'expense'), (e) => e.amount);
      const t = books.tenancies.find((y) => y.propertyId === x.id && y.isActive);
      return { p: x, t, inc, exp, cats: byCat(mine.filter((e) => e.meta.pnl === 'expense')) };
    });
    return { p, props, cats: byCat(es.filter((e) => e.meta.pnl === 'expense')) };
  }, [books, period]);
  const inc = d.p.incomeTotal; const exp = d.p.regular + d.p.oneTimeTotal;
  const active = books.tenancies.filter((t) => t.isActive);
  const due = sum(active, (t) => t.balance);
  const held = sum(active, (t) => t.advanceHeld);
  const flagged = active.filter((t) => t.startProblem);
  return (
    <>
      <PeriodPicker state={ps} />
      {due > 0.5 && <a className="v2-warn" href={href('/rentals/tenants')}><span aria-hidden="true">⚠️</span><span><strong>Rent not received: {rs(due)}</strong> · {active.filter((t) => t.balance > 0.5).map((t) => `${t.propertyName} (${t.unpaidMonths.map((m) => fmtMonth(m.mk, { year: false })).join(', ')})`).join(' · ')}</span></a>}
      {flagged.length > 0 && <a className="v2-warn" href={href('/rentals/tenants')}><span aria-hidden="true">📅</span><span><strong>Check the move-in date</strong> · {flagged.map((t) => t.propertyName).join(', ')}</span></a>}
      <Kpis>
        <Kpi kind="in" label="Rent received" value={rs(inc)} sub={period.label} tone="g" />
        <Kpi kind="out" label="Expenses" value={rs(exp)} />
        <Kpi kind="net" label="Net" value={rs(inc - exp)} tone={inc - exp >= 0 ? 'g' : 'r'} sub={inc > 0 ? `${pct(inc - exp, inc)} margin` : '—'} />
        <Kpi label="Rent due now" value={rs(due)} sub={`${active.length} ${active.length === 1 ? 'tenant' : 'tenants'}`} tone={due > 0.5 ? 'r' : undefined} />
        <Kpi kind="gold" label="Advances held" value={rs(held)} sub="To be returned when tenants leave" />
      </Kpis>
      <div className="v2-seg">
        {d.props.map(({ p, t, inc: i, exp: x, cats }) => (
          <Card key={p.id} title={p.name} right={<a className="v2-more" href={href('/property/' + p.id)}>Open ↗</a>}>
            <Muted>{t ? `${t.tenantName} · ${rs(t.currentRent)} a month` : 'No tenant at the moment'}</Muted>
            <Trio inc={i} exp={x} />
            {t && <div>{t.unpaidMonths.length ? <Tag>{rs(t.balance)} due</Tag> : <Tag kind="g">Rent up to date</Tag>}</div>}
            {x > 0 && <Breakdown title="Expense breakdown" kind="blue" total={x} rows={cats.slice(0, 4)} />}
          </Card>
        ))}
      </div>
      {d.props.length === 0 && <Card><Muted>No rental property yet. Add one under Properties.</Muted></Card>}
      {d.cats.length > 0 && <Card title="All rental expenses, by category"><Breakdown kind="blue" total={exp} rows={d.cats} /></Card>}
    </>
  );
}

function Tenants() {
  const { books, can } = useData();
  const ts = books.tenancies.slice().sort((a, b) => Number(b.isActive) - Number(a.isActive) || (b.start || '').localeCompare(a.start || ''));
  return (
    <Card title="Tenants">
      <Table head={['Tenant', 'Property', { label: 'Rent a month', r: 1 }, 'Moved in', 'Due on', { label: 'Rent due now', r: 1 }, { label: 'Advance held', r: 1 }, 'Status']} empty="No tenants yet. Open a property to add one."
        onRow={(r) => go('/property/' + r.t.propertyId)}
        rows={ts.map((t) => ({
          key: t.id, t, cells: [t.tenantName || '—', t.propertyName, rs(t.currentRent), t.start ? fmtDate(t.start) : '—', `Day ${t.dueDay}`, t.balance > 0.5 ? rs(t.balance) : '', t.advanceHeld ? rs(t.advanceHeld) : '',
            !t.isActive ? <Tag kind="n">Moved out</Tag> : t.startProblem ? <Tag>Check the move-in date</Tag> : t.unpaidMonths.length ? <Tag>{t.unpaidMonths.length} {t.unpaidMonths.length === 1 ? 'month' : 'months'} due</Tag> : <Tag kind="g">Up to date</Tag>],
        }))}
        foot={['Total', '', rs(sum(ts.filter((t) => t.isActive), (t) => t.currentRent)), '', '', rs(sum(ts, (t) => t.balance)), rs(sum(ts, (t) => t.advanceHeld)), '']} />
      <Muted>Tap a tenant to open the property, with every month of rent{can.write ? ' and a reminder message to send' : ''}.</Muted>
    </Card>
  );
}

function Transactions({ business }) {
  const { books, today, can } = useData();
  const wide = useWide();
  const ps = usePeriod(today, 'year');
  const rows = books.entries.filter((e) => e.business === business && inRange(e.date, ps.period) && e.kind !== 'advance_recovery').slice().sort((a, b) => b.date.localeCompare(a.date));
  const tIn = sum(rows.filter((e) => e.dir === 'in'), (e) => e.amount);
  const tOut = sum(rows.filter((e) => e.dir === 'out'), (e) => e.amount);
  const open = (e) => { if (can.write) go('/pay', { entry: e.id }); };
  const prop = (e) => books.propName(propOf(books, e));
  return (
    <>
      <PeriodPicker state={ps} />
      <Card title={`${business === 'home' ? 'Expenses' : 'Transactions'} · ${ps.period.label}`}>
        {wide ? (
          <Table head={['Date', 'Property', business === 'home' ? 'Paid to' : 'With', 'For', ...(business === 'home' ? [] : [{ label: 'In', r: 1 }]), { label: 'Out', r: 1 }, 'How', 'Handled by', 'Note']} empty="Nothing in this period."
            onRow={can.write ? (r) => open(r.e) : undefined}
            rows={rows.map((e) => ({ key: e.id, e, cells: [fmtDate(e.date, { year: false, dow: true }), prop(e), e.party || '', catOf(e) === e.cat ? e.forText : catOf(e), ...(business === 'home' ? [] : [e.dir === 'in' ? inr(e.amount) : '']), e.dir === 'out' ? inr(e.amount) : '', MODE_LABEL[e.mode] || '', e.by || '', [photoBadge(e), e.note].filter(Boolean).join(' · ')] }))}
            foot={['Total', `${rows.length} entries`, '', '', ...(business === 'home' ? [] : [inr(tIn)]), inr(tOut), '', '', '']} />
        ) : (<>
          {rows.length === 0 && <Muted>Nothing in this period.</Muted>}
          {rows.map((e) => <Row key={e.id} top onClick={can.write ? () => open(e) : undefined} left={<><strong>{prop(e) || e.party}</strong> · {catOf(e) === e.cat ? e.forText : catOf(e)}</>} sub={[fmtDate(e.date, { year: false, dow: true }), e.party, MODE_LABEL[e.mode], e.by, e.note].filter(Boolean).join(' · ')} right={<span className={e.dir === 'in' ? 'v2-green' : ''} style={{ fontWeight: 600 }}>{inr(e.signed, { sign: true })}</span>} />)}
          {rows.length > 0 && <Row left={<strong>{rows.length} entries</strong>} right={<strong>{business === 'home' ? `out ${inr(tOut)}` : `in ${inr(tIn)} · out ${inr(tOut)}`}</strong>} />}
        </>)}
        {can.write && rows.length > 0 && <Muted>Tap an entry to change or delete it.</Muted>}
      </Card>
    </>
  );
}

function HomeOverview() {
  const { books, today } = useData();
  const ps = usePeriod(today, 'year');
  const period = ps.period;
  const es = books.entries.filter((e) => e.business === 'home' && e.meta.pnl === 'expense' && inRange(e.date, period));
  const total = sum(es, (e) => e.amount);
  const income = books.pnl(period).incomeTotal;
  const homes = books.properties.filter((p) => p.kind === 'home').map((p) => {
    const mine = es.filter((e) => propOf(books, e) === p.id);
    return { p, spent: sum(mine, (e) => e.amount), count: mine.length, cats: byCat(mine) };
  });
  const biggest = es.slice().sort((a, b) => b.amount - a.amount).slice(0, 5);
  return (
    <>
      <PeriodPicker state={ps} />
      <Kpis>
        <Kpi kind="out" label="Total spent" value={rs(total)} sub={`${es.length} ${es.length === 1 ? 'entry' : 'entries'} · ${period.label}`} />
        <Kpi label="Homes" value={String(homes.length)} sub={homes.length ? `${rs(total / Math.max(1, homes.length))} each on average` : ''} />
        <Kpi kind="net" label="% of income" value={income ? pct(total, income) : '—'} sub="Of all income in the period" />
      </Kpis>
      <div className="v2-seg">
        {homes.map(({ p, spent, count, cats }) => (
          <Card key={p.id} title={p.name} right={<a className="v2-more" href={href('/property/' + p.id)}>Open ↗</a>}>
            <span className="v2-kpi-l">Spent</span>
            <strong className="v2-kpi-v">{rs(spent)}</strong>
            <Muted>{count} {count === 1 ? 'entry' : 'entries'}</Muted>
            {spent > 0 && <Breakdown title="By category" total={spent} rows={cats.slice(0, 5)} />}
          </Card>
        ))}
      </div>
      {homes.length === 0 && <Card><Muted>No home yet. Add one under Homes.</Muted></Card>}
      <Card title="Biggest expenses">
        {biggest.length === 0 && <Muted>Nothing spent in this period.</Muted>}
        {biggest.map((e) => <Row key={e.id} to={href('/pay', { entry: e.id })} left={<><strong>{catOf(e)}</strong> · {books.propName(propOf(books, e))}</>} sub={fmtDate(e.date)} right={<strong>{rs(e.amount)}</strong>} />)}
      </Card>
    </>
  );
}

function Categories() {
  const { books, today } = useData();
  const ps = usePeriod(today, 'year');
  const es = books.entries.filter((e) => e.business === 'home' && e.meta.pnl === 'expense' && inRange(e.date, ps.period));
  const total = sum(es, (e) => e.amount);
  const cats = byCat(es);
  return (
    <>
      <PeriodPicker state={ps} />
      <div className="v2-two">
        <Card title="By category">
          <Breakdown total={total} rows={cats.map(([c, v]) => [c, v, `${pct(v, total)} of spending`])} empty="Nothing spent in this period." />
          <div className="v2-brk-f"><span>Total</span><span className="v2-num">{rs(total)}</span></div>
        </Card>
        <Card title="Category by home">
          <Table head={['Category', ...books.properties.filter((p) => p.kind === 'home').map((p) => ({ label: p.name, r: 1 })), { label: 'Total', r: 1 }]} empty="Nothing spent in this period."
            rows={cats.map(([c, v]) => ({ key: c, cells: [c, ...books.properties.filter((p) => p.kind === 'home').map((p) => { const x = sum(es.filter((e) => catOf(e) === c && propOf(books, e) === p.id), (e) => e.amount); return x ? rs(x) : ''; }), <strong>{rs(v)}</strong>] }))} />
        </Card>
      </div>
    </>
  );
}
