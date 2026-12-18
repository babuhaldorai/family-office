import React, { useMemo, useState } from 'react';
import { useData } from '../data/DataContext';
import { Page, Card, Row, Tag, Money, Tabs, Table, Select, Muted, Btn, Field, Text, Num, DateField, PayHow, Check, useWide, go, href, download, useForm } from '../ui/kit';
import { usePeriod, PeriodPicker } from '../ui/Period';
import { inr, inRange, sum, fmtDate, num, r2, daysBetween } from '../core/util';
import { photoBadge, photosOf } from '../core/photos';
import { Icon } from '../ui/Icons';
import { DIFF_LABEL, MODE_LABEL, DEFAULT_KG_RATE } from '../core/books';
import { deliveriesCSV } from '../core/backup';
import { equipmentOps, removeWithPayments } from '../data/actions';
import { useDelete } from '../data/useDelete';
import { TeaDashboard, Advances, Maintenance, TeaAnalytics, Weather, Leases } from './TeaMore';
import { YearOnYear } from '../ui/Summary';
import WorkerWages from './WorkerWages';

const STATUS = { paid: ['g', 'Agent paid'], part: ['', 'Part paid'], due: ['', 'Agent to pay'], norate: ['', 'Rate not known'] };
// Tabs in the old app's order (owner's choice, 16 Dec 2026)
const TABS = [['dashboard', 'Dashboard'], ['harvest', 'Harvest log'], ['payments', 'Payments'], ['wages', 'Worker wages'], ['account', 'Tea account'], ['advances', 'Advances'], ['maintenance', 'Maintenance'], ['analytics', 'Analytics'], ['people', 'People & fields'], ['weather', 'Weather'], ['leases', 'Field leases'], ['yoy', 'Year on year']];
const ENTRY_TABS = ['harvest', 'maintenance', 'people', 'weather'];
const ALIAS = { fields: 'people', equipment: 'maintenance' };
const TITLES = { dashboard: 'Tea Plantation', harvest: 'Harvest log', payments: 'Payments', wages: 'Worker wages', account: 'Tea account', advances: 'Advances', maintenance: 'Maintenance', analytics: 'Analytics', people: 'People & fields', weather: 'Weather', leases: 'Field leases', yoy: 'Year on year' };

export default function Tea({ tab }) {
  const { can } = useData();
  const tabs = can.money ? TABS : TABS.filter(([k]) => ENTRY_TABS.includes(k));
  const want = ALIAS[tab] || tab || tabs[0][0];
  const shown = tabs.some(([k]) => k === want) ? want : tabs[0][0];
  const tabBar = <Tabs tabs={tabs} value={shown} onChange={(t) => go('/tea/' + t)} />;
  return (
    <Page kicker="Tea Plantation" title={TITLES[shown] || 'Tea'} right={<>
      {can.harvest && <a className="v2-btn sm" href={href('/harvest')}>+ Harvest</a>}
      {can.write && <a className="v2-btn sec sm" href={href('/pay', { type: 'agent', from: 'tea' })}>+ Agent pay</a>}
      {can.write && <a className="v2-btn sec sm" href={href('/pay', { type: 'worker', kind: 'wages', from: 'tea' })}>+ Worker pay</a>}
    </>}>
      {shown === 'harvest' ? <HarvestLog tabBar={tabBar} /> : <Card>{tabBar}</Card>}
      {shown === 'dashboard' && <TeaDashboard />}
      {shown === 'payments' && <TeaPayments />}
      {shown === 'wages' && <WorkerWages />}
      {shown === 'account' && <Account />}
      {shown === 'advances' && <Advances />}
      {shown === 'maintenance' && <Maintenance manure={can.money ? <Manure /> : null} equipment={can.money ? <><div className="v2-flab">Equipment</div><Equipment /></> : null} />}
      {shown === 'analytics' && <TeaAnalytics />}
      {shown === 'people' && (<>{can.money && <People />}<div className="v2-flab">Fields</div><Fields /></>)}
      {shown === 'weather' && <Weather />}
      {shown === 'leases' && <Leases />}
      {shown === 'yoy' && <YearOnYear business="tea" kg />}
    </Page>
  );
}

function HarvestLog({ tabBar }) {
  const { books, today, can } = useData();
  const del = useDelete();
  const wide = useWide();
  const ps = usePeriod(today, 'month');
  const [fieldId, setField] = useState('');
  const [agentId, setAgent] = useState('');
  const [workerId, setWorker] = useState('');
  const rows = useMemo(() => books.deliveries.filter((d) => inRange(d.date, ps.period) && (!fieldId || d.fieldId === fieldId) && (!agentId || d.agentId === agentId) && (!workerId || d.workers.some((w) => w.workerId === workerId))).slice().reverse(), [books, ps.period, fieldId, agentId, workerId]);
  const rated = rows.filter((d) => d.value != null);
  const unratedKg = sum(rows.filter((d) => d.value == null), (d) => d.net);
  const netKg = sum(rows, (d) => d.net);
  const ratedKg = sum(rated, (d) => d.net);
  const avgRate = ratedKg > 0 ? sum(rated, (d) => d.value) / ratedKg : null;
  // a small mark on a harvest where someone was not on the usual ₹6 a kg
  const rateMark = (d) => {
    if (!can.money) return null;
    const odd = d.workers.filter((w) => w.kgRate > 0 && w.kgRate !== DEFAULT_KG_RATE);
    const day = d.workers.filter((w) => w.dayWage > 0);
    if (!odd.length && !day.length) return null;
    const label = [...new Set(odd.map((w) => `₹${w.kgRate}`)), day.length ? 'Day wage' : ''].filter(Boolean).join(' · ');
    const tip = [...odd.map((w) => `${books.nameOf(w.workerId)}: ₹${w.kgRate} a kg${w.rateNote ? ` (${w.rateNote})` : ''}`), ...day.map((w) => `${books.nameOf(w.workerId)}: daily wage`)].join('\n');
    return <span className="v2-ratemark" title={tip}>{label}</span>;
  };
  const monthName = (ps.preset === 'month' || ps.preset === 'lastMonth') ? new Date(ps.period.from + 'T00:00:00Z').toLocaleString('en-IN', { month: 'long', timeZone: 'UTC' }) : '';
  const title = monthName ? `${monthName} harvests` : 'Harvests';
  const kg = (v) => v.toFixed(1);
  const photo = (d) => (photosOf(d).length ? <span className="v2-ico" title="Slip photo"><Icon name="photo" title="Slip photo" /></span> : null);
  const open = can.harvest ? (id) => go('/harvest/' + id) : undefined;
  const head = can.money
    ? ['Date', 'Field', 'Agent', { label: 'Weighed', r: 1 }, { label: 'Deducted', r: 1 }, { label: 'Net kg', r: 1 }, { label: 'Rate', r: 1 }, { label: 'From agent', r: 1 }, { label: 'Wages', r: 1 }, 'Status', 'Slip photo']
    : ['Date', 'Field', 'Agent', { label: 'Weighed', r: 1 }, { label: 'Deducted', r: 1 }, { label: 'Net kg', r: 1 }, 'Picked by', 'Slip photo'];
  return (
    <>
      <Card>
        {tabBar}
        <div className="v2-line" />
        <PeriodPicker state={ps} />
        <div className="v2-cols v2-filters">
          <Select aria-label="Field" value={fieldId} onChange={setField} options={books.fields.map((f) => [f.id, f.name])} placeholder="All fields" />
          <Select aria-label="Agent" value={agentId} onChange={setAgent} options={books.agents.map((a) => [a.id, a.name])} placeholder="All agents" />
          <Select aria-label="Worker" value={workerId} onChange={setWorker} options={books.workers.map((w) => [w.id, w.name])} placeholder="All workers" />
        </div>
      </Card>

      <div className="v2-tiles">
        <div className="v2-tile hl"><span className="v2-tile-l">Net harvest</span><span className="v2-tile-v">{kg(netKg)} kg</span></div>
        {can.money && <div className="v2-tile"><span className="v2-tile-l">From agents</span><span className="v2-tile-v">{inr(sum(rated, (d) => d.value))}</span></div>}
        {can.money && <div className="v2-tile"><span className="v2-tile-l">Wages</span><span className="v2-tile-v">{inr(sum(rows, (d) => d.wages))}</span></div>}
        {!can.money && <div className="v2-tile"><span className="v2-tile-l">Harvest days</span><span className="v2-tile-v">{rows.length}</span></div>}
      </div>

      <Card title={title} right={rows.length > 0 && <button type="button" className="v2-btn sec sm" onClick={() => download(`harvest-${ps.period.from}-to-${ps.period.to}.csv`, deliveriesCSV(books, rows))}>↓ Download</button>}>
        <div className="v2-muted v2-ct-sub">{rows.length} {rows.length === 1 ? 'day' : 'days'}{can.harvest && rows.length ? (wide ? ' · Select a row to edit' : ' · Tap a record to edit') : ''}</div>
        {wide && (
        <Table
          head={head} empty="No harvest in this period."
          onRow={open ? (r) => open(r.key) : undefined}
          onDelete={can.harvest ? (r) => del.delivery(r.key) : undefined}
          rows={rows.map((d) => ({
            key: d.id,
            cells: can.money ? [
              <span><strong>{fmtDate(d.date, { year: false, dow: true })}</strong>{rateMark(d)}</span>, d.fieldName, d.agentName, kg(d.gross), kg(d.ded), <strong className="v2-green">{kg(d.net)}</strong>,
              d.rate != null ? d.rate.toFixed(2) : '—', d.value != null ? inr(d.value) : '—', inr(d.wages),
              <Tag kind={STATUS[d.agentStatus][0]}>{STATUS[d.agentStatus][1]}</Tag>, photo(d),
            ] : [<strong>{fmtDate(d.date, { year: false, dow: true })}</strong>, d.fieldName, d.agentName, kg(d.gross), kg(d.ded), <strong className="v2-green">{kg(d.net)}</strong>, d.workers.map((w) => books.nameOf(w.workerId)).join(', '), photo(d)],
          }))}
          foot={can.money
            ? ['Total', `${rows.length} days`, '', kg(sum(rows, (d) => d.gross)), kg(sum(rows, (d) => d.ded)), kg(netKg), avgRate != null ? `avg ${avgRate.toFixed(2)}` : '', inr(sum(rated, (d) => d.value)), inr(sum(rows, (d) => d.wages)), '', '']
            : ['Total', `${rows.length} days`, '', kg(sum(rows, (d) => d.gross)), kg(sum(rows, (d) => d.ded)), kg(netKg), '', '']}
        />
        )}
        {!wide && rows.length === 0 && <Muted>No harvest in this period.</Muted>}
        {!wide && rows.map((d) => (
          <div key={d.id} className="v2-rec">
            <div className="v2-rec-h"><span><strong>{fmtDate(d.date, { year: false, dow: true })}</strong>{rateMark(d)}</span>{can.money && <Tag kind={STATUS[d.agentStatus][0]}>{STATUS[d.agentStatus][1]}</Tag>}</div>
            <div className="v2-rec-sub">{d.fieldName} · {d.agentName}</div>
            <div className="v2-rec-grid">
              <span><em>Weighed</em>{kg(d.gross)}</span><span><em>Deducted</em>{kg(d.ded)}</span><span className="g"><em>Net kg</em>{kg(d.net)}</span>
            </div>
            {can.money ? (
              <div className="v2-rec-grid v2-line">
                <span><em>Rate</em>{d.rate != null ? d.rate.toFixed(2) : '—'}</span><span><em>From agent</em>{d.value != null ? inr(d.value) : '—'}</span><span><em>Wages</em>{inr(d.wages)}</span>
              </div>
            ) : <div className="v2-rec-sub">{d.workers.map((w) => books.nameOf(w.workerId)).join(', ')}</div>}
            <div className="v2-rec-f">
              {open ? <button type="button" className="v2-tag g" onClick={() => open(d.id)}>Edit entry ↗</button> : <span />}
              <span className="v2-rec-ic">{photo(d)}{can.harvest && <button type="button" className="v2-del" aria-label="Delete this harvest" title="Delete this harvest" onClick={() => del.delivery(d.id)}><Icon name="bin" /></button>}</span>
            </div>
          </div>
        ))}
        {!wide && rows.length > 0 && (
          <div className="v2-sumbar v2-recsum">
            <div><strong>{rows.length} {rows.length === 1 ? 'day' : 'days'} · {kg(sum(rows, (d) => d.gross))} kg weighed</strong>
              <div className="v2-green" style={{ fontWeight: 600 }}>{kg(sum(rows, (d) => d.ded))} kg deducted · {kg(netKg)} kg net</div></div>
          </div>
        )}
        {can.money && rows.length > 0 && (
          <div className="v2-avgrate">
            <span>Average agent rate</span>
            <strong>{avgRate != null ? `₹${avgRate.toFixed(2)} a kg` : 'Not known yet'}</strong>
            <em>{avgRate != null ? `on ${kg(ratedKg)} kg priced` : 'no agent has paid for these yet'}{netKg > 0 ? ` · wages ₹${(sum(rows, (d) => d.wages) / netKg).toFixed(2)} a kg` : ''}</em>
          </div>
        )}
        {can.money && unratedKg > 0 && <div className="v2-notice">{unratedKg.toFixed(1)} kg is waiting for a rate, so it is not in the money total yet.</div>}
      </Card>
    </>
  );
}

// Agent and worker payments in one place: who is waiting, with one tap to pay,
// then every agent payment, wage, and advance in the period.
const PAY_KINDS = { tea_sale: 'Agent paid', wages: 'Wages', advance: 'Advance' };
function TeaPayments() {
  const { books, today, can } = useData();
  const wide = useWide();
  const ps = usePeriod(today, 'month');
  const [who, setWho] = useState('all');
  const [partyId, setParty] = useState('');
  const agentsWaiting = books.agents.filter((a) => a.unratedKg > 0 || a.balance > 0.5);
  const workersDue = books.workers.filter((w) => w.due > 0.5);
  const people = who === 'agent' ? books.agents : who === 'worker' ? books.workers : [...books.agents, ...books.workers];
  const rows = books.entries.filter((e) => PAY_KINDS[e.kind] && inRange(e.date, ps.period)
    && (who === 'all' || (who === 'agent') === (e.kind === 'tea_sale')) && (!partyId || e.partyId === partyId));
  const open = (e) => { if (can.write) go('/pay', { entry: e.id, from: 'tea' }); };
  const inTotal = sum(rows.filter((e) => e.kind === 'tea_sale'), (e) => e.amount);
  const outTotal = sum(rows.filter((e) => e.kind !== 'tea_sale'), (e) => e.amount);
  return (
    <>
      <div className="v2-two">
        <Card title="Agents to pay us">
          {agentsWaiting.map((a) => (
            <Row key={a.id} top to={can.write ? href('/pay', { type: 'agent', party: a.id, from: 'tea' }) : undefined}
              left={<strong>{a.name}</strong>}
              sub={[a.unratedKg > 0 ? `${a.unratedKg.toFixed(1)} kg waiting for a rate` : '', a.unrated.length ? `oldest ${fmtDate(a.unrated[0].date, { year: false })}` : ''].filter(Boolean).join(' · ')}
              right={<Tag>{a.balance > 0.5 ? <><Money v={a.balance} /> owed</> : 'Record payment'}</Tag>} />
          ))}
          {agentsWaiting.length === 0 && <Muted>Every agent has paid.</Muted>}
        </Card>
        <Card title="Workers to pay">
          {workersDue.map((w) => (
            <Row key={w.id} top to={can.write ? href('/pay', { type: 'worker', kind: 'wages', party: w.id, from: 'tea' }) : undefined}
              left={<strong>{w.name}</strong>}
              sub={[`${w.unpaidDays} unpaid ${w.unpaidDays === 1 ? 'day' : 'days'} · ${w.unpaidKg.toFixed(1)} kg`, w.advanceBalance > 0.5 ? `advance owed ${inr(w.advanceBalance)}` : ''].filter(Boolean).join(' · ')}
              right={<Tag>Pay <Money v={w.due} /></Tag>} />
          ))}
          {workersDue.length === 0 && <Muted>All wages are paid.</Muted>}
          {workersDue.length > 1 && <Row left={<strong>Total wages due</strong>} right={<strong><Money v={sum(workersDue, (w) => w.due)} /></strong>} />}
        </Card>
      </div>

      <PeriodPicker state={ps} />
      <div className="v2-cols">
        <Select aria-label="Agents or workers" value={who} onChange={(v) => { setWho(v); setParty(''); }} options={[['all', 'All'], ['agent', 'Agents'], ['worker', 'Workers']]} />
        <Select aria-label="Person" value={partyId} onChange={setParty} options={people.map((p) => [p.id, p.name])} placeholder="Everyone" />
      </div>
      <Card title={`Payments · ${ps.period.label}${can.write ? ' · tap one to change it' : ''}`}>
        {wide ? (
          <Table head={['Date', 'With', 'What', { label: 'Received', r: 1 }, { label: 'Paid', r: 1 }, 'How', 'Handled by', 'Note']} empty="No agent or worker payments in this period."
            onRow={can.write ? (r) => open(r.e) : undefined}
            rows={rows.map((e) => ({ key: e.id, e, cells: [fmtDate(e.date, { year: false, dow: true }), e.party, e.kind === 'tea_sale' ? e.forText : PAY_KINDS[e.kind], e.dir === 'in' ? inr(e.amount) : '', e.dir === 'out' ? inr(e.amount) : '', MODE_LABEL[e.mode] || '', e.by || '', [photoBadge(e), e.diffComment, e.note].filter(Boolean).join(' · ')] }))}
            foot={['Total', `${rows.length} payments`, '', inr(inTotal), inr(outTotal), '', '', '']} />
        ) : (<>
          {rows.length === 0 && <Muted>No agent or worker payments in this period.</Muted>}
          {rows.map((e) => (
            <Row key={e.id} top onClick={can.write ? () => open(e) : undefined}
              left={<><strong>{e.party}</strong> · {e.kind === 'tea_sale' ? e.forText : PAY_KINDS[e.kind]}</>}
              sub={[fmtDate(e.date, { year: false, dow: true }), e.by, photoBadge(e), e.diffComment || e.note].filter(Boolean).join(' · ')}
              right={<span className={e.dir === 'in' ? 'v2-green' : ''} style={{ fontWeight: 600 }}>{inr(e.signed, { sign: true })}</span>} />
          ))}
          {rows.length > 0 && <Row left={<strong>{rows.length} payments</strong>} right={<strong>in {inr(inTotal)} · out {inr(outTotal)}</strong>} />}
        </>)}
      </Card>
    </>
  );
}

function Account() {
  const { books, today } = useData();
  const ps = usePeriod(today, 'month');
  const t = useMemo(() => books.teaAccount(ps.period), [books, ps.period]);
  const settled = r2(t.paid + t.advRecovered);
  return (
    <>
      <PeriodPicker state={ps} presets={['week', 'month', 'lastMonth', 'year', 'all', 'custom']} />
      <div className="v2-two">
        <Card title="Kg" right={<Tag kind={t.kgOk ? 'g' : 'r'}>{t.kgOk ? 'Matches' : 'Does not match'}</Tag>}>
          <Row left="Weighed" right={`${t.weighed.toFixed(1)} kg`} />
          <Row left={`Deducted (bags ${t.bagDed.toFixed(1)} + water ${t.waterDed.toFixed(1)}${t.otherDed ? ` + other ${t.otherDed.toFixed(1)}` : ''})`} right={`−${t.deducted.toFixed(1)} kg`} />
          <Row left={<strong>Net kg the agents pay for</strong>} right={<strong>{t.netAgent.toFixed(1)} kg</strong>} />
          <Row left={<strong>Net kg the workers are paid for</strong>} right={<strong>{t.netWorkers.toFixed(1)} kg</strong>} />
        </Card>
        <Card title="From agents, for leaf delivered in this period">
          <Row left={`Value at confirmed rates · ${(t.netAgent - t.unratedKg).toFixed(1)} kg`} right={<Money v={t.agentValue} />} />
          {t.unratedKg > 0 && <Row left="Waiting for a rate" right={`${t.unratedKg.toFixed(1)} kg`} />}
          <Row left="Received in this period" right={<Money v={t.received} />} />
          {books.agents.filter((a) => Math.abs(a.balance) > 0.5).map((a) => <Row key={a.id} to={href('/pay', { type: 'agent', party: a.id })} left={`${a.name} ${a.balance > 0 ? 'still owes, in total' : 'has overpaid, in total'}`} right={<Tag><Money v={Math.abs(a.balance)} /></Tag>} />)}
        </Card>
        <Card title="To workers, for harvests in this period">
          <Row left={`Wages earned · ${t.netWorkers.toFixed(1)} kg`} right={<Money v={t.earned} />} />
          <Row left="Paid in this period" right={<Money v={t.paid} />} />
          {t.advRecovered > 0 && <Row left="Taken back from advances" right={<Money v={t.advRecovered} />} />}
          <Row left="Paid plus advances taken back" right={<Money v={settled} />} />
          {books.workers.filter((w) => Math.abs(w.due) > 0.5).map((w) => <Row key={w.id} to={href('/pay', { type: 'worker', party: w.id })} left={`${w.name} ${w.due > 0 ? 'is still owed, in total' : 'has been paid ahead, in total'}`} right={<Tag><Money v={Math.abs(w.due)} /></Tag>} />)}
        </Card>
        <Card title="Differences in this period, and why">
          {t.diffs.length === 0 && <Muted>Every payment in this period matched what was expected.</Muted>}
          {t.diffs.map((e) => (
            <Row key={e.id} top to={href('/pay', { entry: e.id })} left={<><strong>{e.party}</strong> · {fmtDate(e.date, { year: false })}</>}
              sub={`${DIFF_LABEL[e.diffReason] || 'No reason given'}${e.diffComment ? ' · ' + e.diffComment : ''}`}
              right={<Tag>{inr(Math.abs(e.diff))} {e.diff > 0 ? 'extra' : 'short'}</Tag>} />
          ))}
        </Card>
      </div>
      <Card title="Rate history, each agent's own dates">
        {books.agents.map((a) => (
          <div key={a.id}>
            <strong>{a.name}</strong>
            {a.ratePeriods.slice(0, 8).map((p, i) => (
              <Row key={i} left={`${p.from === p.to ? fmtDate(p.to) : fmtDate(p.from, { year: false }) + ' – ' + fmtDate(p.to)} · ${p.kg.toFixed(1)} kg`} right={p.rate != null ? `₹${p.rate.toFixed(2)}` : <span className="v2-muted">not paid yet</span>} />
            ))}
            {a.ratePeriods.length === 0 && <Muted>No deliveries yet.</Muted>}
            {a.ratePeriods.length > 8 && <Muted>{a.ratePeriods.length - 8} earlier periods are in Reports → Agents.</Muted>}
          </div>
        ))}
      </Card>
    </>
  );
}

function Fields() {
  const { books, today, can } = useData();
  return (
    <>
      <div className="v2-two">
        {books.fields.map((f) => {
          const lease = books.activeLeaseOn(f.id, today);
          const lastH = books.deliveries.filter((d) => d.fieldId === f.id).pop();
          return (
            <Card key={f.id} title={f.name} right={lease ? <Tag>Leased to {lease.lessee || 'someone'}</Tag> : null}>
              <Row left={`${f.acres || '?'} acres`} right={lastH ? `Last harvest ${fmtDate(lastH.date, { year: false })}` : 'No harvest yet'} />
              <div className="v2-cols">
                <a className="v2-btn sec" href={href('/field/' + f.id)}>Plan and history</a>
                {can.harvest && <a className="v2-btn sec" href={href('/field/' + f.id + '/work', { add: 1 })}>+ Field work</a>}
              </div>
            </Card>
          );
        })}
      </div>
      {books.fields.length === 0 && <Card><Muted>No fields yet.</Muted><a className="v2-btn" href={href('/admin/lists')}>Add a field</a></Card>}
    </>
  );
}

function Manure() {
  const { books, can, run } = useData();
  const del = useDelete();
  return (
        <Card title="Manure">
          <div className="v2-cols">
            {can.write && <a className="v2-btn sec sm" href={href('/stock')}>+ Bought</a>}
            {can.write && <a className="v2-btn sec sm" href={href('/mix')}>+ Mixed</a>}
            {can.harvest && <a className="v2-btn sm" href={href('/apply')}>+ Applied to fields</a>}
          </div>
          {books.stock.length === 0 && <Muted>No manure logged yet.</Muted>}
          {books.stock.map((s) => (s.kind === 'mix' ? (
            <Row key={s.id} top to={can.write ? href('/mix/' + s.id) : undefined}
              onDelete={can.write ? () => { if (s.used > 0) { del.bill('stock', s.id, s.name); return; } if (window.confirm(`Delete ${s.name}? The bags go back to what was bought.`)) run({ ops: [{ col: 'stock', id: s.id, remove: true }] }, 'Moved to the recycle bin'); } : undefined} deleteLabel={`Delete ${s.name}`}
              left={<><strong>{s.name}</strong> · mixed {fmtDate(s.date)}</>}
              sub={`${s.ratio.map((x) => `${x.name} ${x.qty}`).join(' + ')} bags → ${s.bags} mixed bags · ${inr(s.unitCost)} a bag · ${s.used} applied`}
              right={<Tag kind={s.left > 0 ? 'g' : 'n'}>{s.left} left</Tag>} />
          ) : (
            <Row key={s.id} top to={can.write ? href('/stock/' + s.id) : undefined} onDelete={can.write ? () => del.bill('stock', s.id, `the purchase of ${s.name}`) : undefined} deleteLabel={`Delete the purchase of ${s.name}`} left={<><strong>{s.name}</strong> · bought {fmtDate(s.date)}</>}
              sub={`${s.bags} bags · ${inr(s.cost)}${num(s.transport) ? ` incl. ${inr(s.transport)} transport` : ''} · ${inr(s.unitCost)} a bag delivered · ${s.used} used`}
              right={<Tag kind={s.left > 0 ? 'g' : 'n'}>{s.left} left</Tag>} />
          )))}
        </Card>
  );
}

function People() {
  const { books, today } = useData();
  return (
    <div className="v2-two">
      <Card title="Workers">
        {books.workers.filter((w) => w.active !== false || Math.abs(w.due) > 0.5 || w.advanceBalance > 0.5).map((w) => (
          <Row key={w.id} top to={href('/worker/' + w.id)}
            left={<strong>{w.name}</strong>}
            sub={[
              w.due > 0.5 ? `${w.unpaidDays} unpaid ${w.unpaidDays === 1 ? 'day' : 'days'} · ${w.unpaidKg.toFixed(1)} kg` : 'Paid up',
              w.advanceBalance > 0.5 ? `advance owed ${inr(w.advanceBalance)}` : '',
              w.lastWork ? `last worked ${fmtDate(w.lastWork, { year: false })}` : '',
            ].filter(Boolean).join(' · ')}
            right={w.due > 0.5 ? <Tag><Money v={w.due} /> due</Tag> : w.due < -0.5 ? <Tag kind="n">{inr(-w.due)} ahead</Tag> : <Tag kind="g">Paid</Tag>} />
        ))}
        {books.workers.length === 0 && <Muted>No workers yet.</Muted>}
        <Row left={<strong>Total wages due</strong>} right={<strong><Money v={sum(books.workers.filter((w) => w.due > 0), (w) => w.due)} /></strong>} />
        <Row left="Total advances outstanding" right={<Money v={sum(books.workers, (w) => w.advanceBalance)} />} />
      </Card>
      <Card title="Agents">
        {books.agents.map((a) => (
          <Row key={a.id} top to={href('/pay', { type: 'agent', party: a.id })}
            left={<strong>{a.name}</strong>}
            sub={[
              a.unratedKg > 0 ? `${a.unratedKg.toFixed(1)} kg waiting for a rate` : '',
              a.avgRate ? `average ₹${a.avgRate.toFixed(2)} per kg` : '',
              a.daysToPay != null ? `pays in about ${a.daysToPay} days` : '',
              a.unrated.length ? `oldest unpaid ${daysBetween(a.unrated[0].date, today)} days ago` : '',
            ].filter(Boolean).join(' · ')}
            right={a.unratedKg > 0 ? <Tag>Record payment</Tag> : a.balance > 0.5 ? <Tag><Money v={a.balance} /> owed</Tag> : <Tag kind="g">Paid</Tag>} />
        ))}
        {books.agents.length === 0 && <Muted>No agents yet.</Muted>}
      </Card>
      <a className="v2-btn sec" href={href('/admin/lists')}>Add or change workers and agents</a>
    </div>
  );
}

function Equipment() {
  const { books, today, can, run } = useData();
  const [open, setOpen] = useState(null);
  const blank = { name: '', date: today, cost: '', lifeYears: '5', note: '', pay: { paid: true, mode: 'bank', by: books.handlers[0], date: today } };
  const [f, set, setAll] = useForm(blank);
  const edit = (q) => { const p = books.entryById.get('pay-' + q.id); setAll({ id: q.id, name: q.name, date: q.date, cost: String(q.cost), lifeYears: String(q.lifeYears), note: q.note || '', pay: { paid: !!p || q.due < 0.5, mode: p?.mode || 'bank', by: p?.by || books.handlers[0], date: p?.date || q.date } }); setOpen('form'); };
  const save = () => { if (run(equipmentOps(f, books), 'Equipment saved')) { setOpen(null); setAll(blank); } };
  // is the machine paying for itself: picking cost per kg with and without it
  const machineKg = sum(books.deliveries.filter((d) => d.machine), (d) => d.net);
  const handRows = books.deliveries.filter((d) => !d.machine);
  const machRows = books.deliveries.filter((d) => d.machine);
  const handCost = sum(handRows, (d) => d.net) > 0 ? sum(handRows, (d) => d.wages) / sum(handRows, (d) => d.net) : null;
  const running = sum(books.equipment, (q) => q.running);
  const machCost = machineKg > 0 ? (sum(machRows, (d) => d.wages) + running) / machineKg : null;
  return (
    <>
      {books.equipment.map((q) => (
        <Card key={q.id} title={q.name} right={can.write && <button type="button" className="v2-link" onClick={() => edit(q)}>Edit</button>}>
          <Row left={`Bought ${fmtDate(q.date)}`} right={<span className="v2-big">{inr(q.cost)}</span>} />
          <Row left="Expected to last" right={`${q.lifeYears} years`} />
          <Row top left="Counted in profit as" sub="Spread over its life, not all in the month it was bought" right={<strong>{inr(q.perYear)} a year</strong>} />
          <Row left="Fuel, repairs and service so far" right={<Money v={q.running} />} />
          {q.due > 0.5 && <Row to={href('/pay', { type: 'bill', bill: 'q-' + q.id })} left="Not paid yet" right={<Tag><Money v={q.due} /></Tag>} />}
          {can.write && <a className="v2-link" href={href('/pay', { type: 'other', kind: 'equipment_run' })}>+ Add fuel, repair or service</a>}
        </Card>
      ))}
      {books.equipment.length === 0 && open !== 'form' && <Card><Muted>No equipment logged. Machines and tools that last several years go here; small items like bags stay as ordinary expenses.</Muted></Card>}
      {books.equipment.length > 0 && (
        <Card title="Is the machine paying for itself?">
          {machineKg > 0 && handCost != null ? (<>
            <Row left="Leaf cut with the machine" right={`${machineKg.toFixed(1)} kg`} />
            <Row left="Picking cost per kg by hand" right={`₹${handCost.toFixed(2)}`} />
            <Row top left="Picking cost per kg with the machine" sub="Wages, fuel and repairs" right={`₹${machCost.toFixed(2)}`} />
            <Row left={<strong>Saved so far</strong>} right={<strong><Money v={Math.round((handCost - machCost) * machineKg)} /></strong>} />
            {handCost > machCost && <Muted>At this rate it pays back {inr(sum(books.equipment, (q) => q.cost))} after about {Math.ceil(sum(books.equipment, (q) => q.cost) / ((handCost - machCost) * (machineKg / Math.max(1, daysBetween(machRows[0].date, today) / 30.44))))} months of use.</Muted>}
          </>) : <Muted>Tick "Cut with the machine" (under More) on harvest days when it is used. Once there are harvests with and without it, this shows the picking cost per kg both ways and how long the machine takes to pay for itself.</Muted>}
        </Card>
      )}
      {can.write && open !== 'form' && <Btn onClick={() => { setAll(blank); setOpen('form'); }}>+ Add equipment bought</Btn>}
      {open === 'form' && (
        <Card title={f.id ? 'Edit equipment' : 'Equipment bought'} hi>
          <Field label="What was bought"><Text value={f.name} onChange={(v) => set('name', v)} placeholder="Tea cutting machine" /></Field>
          <div className="v2-cols">
            <DateField label="Bought on" value={f.date} onChange={(v) => set('date', v)} />
            <Field label="Price (₹)"><Num value={f.cost} onChange={(v) => set('cost', v)} /></Field>
            <Field label="Years it should last"><Num value={f.lifeYears} onChange={(v) => set('lifeYears', v)} /></Field>
          </div>
          <Field label="Note"><Text value={f.note} onChange={(v) => set('note', v)} /></Field>
          <Check checked={f.pay.paid} onChange={(v) => set('pay', (p) => ({ ...p, paid: v }))}>Already paid</Check>
          {f.pay.paid && <PayHow value={f.pay} onChange={(v) => set('pay', (p) => ({ ...p, ...v }))} handlers={books.handlers} />}
          <div className="v2-cols"><Btn onClick={save}>Save</Btn><Btn kind="sec" onClick={() => setOpen(null)}>Cancel</Btn></div>
          {f.id && <Btn kind="danger" onClick={() => { if (window.confirm('Move this equipment and its purchase payment to the recycle bin?') && run(removeWithPayments('equipment', f.id, books), 'Moved to the recycle bin')) setOpen(null); }}>Delete</Btn>}
        </Card>
      )}
    </>
  );
}
