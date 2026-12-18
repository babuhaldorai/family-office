// Tea → Worker wages: for any period, each worker's harvest days, kg, rate(s),
// daily wages and kind of work, what they earned, how much of it is paid and
// how much is still owed. Field work, recorded as a group, is listed below.
import React, { useMemo } from 'react';
import { useData } from '../data/DataContext';
import { Card, Tag, Table, Muted, go, href, download } from '../ui/kit';
import { usePeriod, PeriodPicker } from '../ui/Period';
import { workerPayBreakdown } from '../core/workerpay';
import { inr, fmtDate, toCSV, sum } from '../core/util';

const STATUS = { paid: ['g', 'Paid'], part: ['', 'Part paid'], owed: ['', 'Owed'], none: ['n', '—'] };
const rs = (v) => inr(Math.round(v));
const rateF = (r) => `₹${Number.isInteger(r) ? r : r.toFixed(2)}`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// "₹6 × 120.0 kg (5 days) = ₹720" or "Daily wage ₹500 × 2 days = ₹1,000"
const rateLine = (x) => (x.kind === 'kg'
  ? `${rateF(x.rate)} × ${x.kg.toFixed(1)} kg (${plural(x.days, 'day', 'days')}) = ${rs(x.amount)}`
  : `Daily wage ${rateF(x.rate)} × ${plural(x.days, 'day', 'days')} = ${rs(x.amount)}`);

export default function WorkerWages() {
  const { books, today } = useData();
  const ps = usePeriod(today, 'month');
  const p = useMemo(() => workerPayBreakdown(books, ps.period), [books, ps.period]);
  const t = p.totals;
  const csv = () => download(`worker-wages-${ps.period.from}-to-${ps.period.to}.csv`, toCSV([
    ['Worker', 'Kind of work', 'Harvest days', 'Net kg', 'Rate(s)', 'By rate', 'By the kg', 'Daily-wage days', 'Daily rate(s)', 'Daily wages', 'Earned', 'Paid', 'Still owed', 'Status'],
    ...p.workers.map((w) => [w.name, w.kinds, w.days, w.kg, w.rates, w.byRate.map(rateLine).join('; '), w.kgWage, w.dayDays, w.dayRates, w.dayWage, w.earned, w.paidFor, w.owed, STATUS[w.status][1]]),
  ]));
  return (
    <>
      <PeriodPicker state={ps} />
      <div className="v2-tiles v2-tiles4">
        <div className="v2-tile"><span className="v2-tile-l">Workers earned</span><span className="v2-tile-v">{rs(t.earned)}</span></div>
        <div className="v2-tile"><span className="v2-tile-l">Paid for that work</span><span className="v2-tile-v">{rs(t.paidFor)}</span></div>
        <div className={'v2-tile' + (t.owed > 0.5 ? ' warn' : ' hl')}><span className="v2-tile-l">Still owed for it</span><span className="v2-tile-v">{rs(t.owed)}</span></div>
        <div className="v2-tile"><span className="v2-tile-l">Field work labour (group)</span><span className="v2-tile-v">{rs(t.fieldLabour)}</span></div>
      </div>

      <Card title="Each worker" right={p.workers.length > 0 && <button type="button" className="v2-btn sec sm" onClick={csv}>↓ Download</button>}>
        <div className="v2-muted v2-ct-sub">{ps.period.label} · tap a worker for their day-by-day list</div>
        <Table empty="No worker earned or was paid anything in this period."
          head={['Worker', { label: 'Days', r: 1 }, { label: 'Net kg', r: 1 }, 'Rate', { label: 'By the kg', r: 1 }, { label: 'Daily wage', r: 1 }, { label: 'Earned', r: 1 }, { label: 'Paid', r: 1 }, { label: 'Still owed', r: 1 }, 'Status']}
          onRow={(r) => go('/worker/' + r.key)}
          rows={p.workers.map((w) => ({
            key: w.id,
            cells: [
              <><strong>{w.name}</strong>{w.kinds && <div className="v2-muted">{w.kinds}</div>}</>,
              String(w.days), w.kg ? w.kg.toFixed(1) : '—', w.byRate.length ? <div className="v2-ratelines">{w.byRate.map((x) => <div key={x.kind + x.rate}>{rateLine(x)}</div>)}</div> : '—',
              w.kgWage ? rs(w.kgWage) : '—',
              w.dayWage ? <>{rs(w.dayWage)}<div className="v2-muted">{w.dayDays} {w.dayDays === 1 ? 'day' : 'days'} · {w.dayRates}</div></> : '—',
              <strong>{rs(w.earned)}</strong>, rs(w.paidFor), w.owed > 0.5 ? <strong>{rs(w.owed)}</strong> : '—',
              <Tag kind={STATUS[w.status][0]}>{STATUS[w.status][1]}</Tag>,
            ],
          }))}
          foot={['Total', String(t.days), t.kg.toFixed(1), '', rs(t.kgWage), t.dayWage ? rs(t.dayWage) : '—', rs(t.earned), rs(t.paidFor), rs(t.owed), '']} />
        {(t.paidInPeriod > 0 || t.advanceGiven > 0) && (
          <Muted>Money that moved in {ps.period.label}: {rs(t.paidInPeriod)} paid in wages{t.advanceGiven > 0 ? `, ${rs(t.advanceGiven)} given as advances` : ''}. “Paid” above counts payments made at any time for this period's work; payments clear the oldest days first.</Muted>
        )}
      </Card>

      {p.byRate.length > 0 && (
        <Card title="By rate, all workers">
          <div className="v2-muted v2-ct-sub">How much of the harvest wages went at each rate in {ps.period.label}</div>
          <Table head={['Rate', { label: 'Workers', r: 1 }, { label: 'Days', r: 1 }, { label: 'Net kg', r: 1 }, { label: 'Amount', r: 1 }]}
            rows={p.byRate.map((x) => ({ key: x.kind + x.rate, cells: [<strong>{x.kind === 'kg' ? `${rateF(x.rate)} a kg` : `Daily wage ${rateF(x.rate)}`}</strong>, String(x.workers), String(x.days), x.kind === 'kg' ? x.kg.toFixed(1) : '—', rs(x.amount)] }))}
            foot={['Total', '', '', t.kg.toFixed(1), rs(sum(p.byRate, (x) => x.amount))]} />
          <Muted>Days at a per-kg rate are harvest days; a worker paid two rates on the same day counts that day under each.</Muted>
        </Card>
      )}

      <Card title="Field work in this period" right={<a className="v2-more" href={href('/tea/maintenance')}>Maintenance ↗</a>}>
        <div className="v2-muted v2-ct-sub">Weeding, pruning, manure and other work is recorded as a group (people × days × rate), not by name.</div>
        <Table empty="No field work with labour in this period."
          head={['Date', 'Field', 'Work', 'How it was paid', { label: 'Labour', r: 1 }, { label: 'Still owed', r: 1 }, 'Status']}
          rows={p.fieldWork.map((f) => ({ key: f.id, cells: [fmtDate(f.date, { year: false, dow: true }), f.fieldName, f.type, f.how, rs(f.labour), f.owed > 0.5 ? <strong>{rs(f.owed)}</strong> : '—', <Tag kind={STATUS[f.status][0]}>{STATUS[f.status][1]}</Tag>] }))}
          foot={p.fieldWork.length ? ['Total', `${p.fieldWork.length} jobs`, '', '', rs(t.fieldLabour), rs(t.fieldOwed), ''] : undefined} />
      </Card>
    </>
  );
}
