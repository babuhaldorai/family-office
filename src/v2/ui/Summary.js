// Pieces of the old app's summary pages (Overview, Tea dashboard, Insights,
// Year on year), drawn in the new look. Numbers always come from the books.
import React, { useMemo, useState } from 'react';
import { useData } from '../data/DataContext';
import { Card, Chips, Muted, Table } from './kit';
import { ChartCard, Columns, SERIES } from './Charts';
import { inr, fmtMonth } from '../core/util';
import { yearOnYear } from '../core/analytics';

const rs = (v) => inr(Math.round(v || 0));
export const pct = (part, whole) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : '—');

// A headline figure with an optional breakdown underneath (old "stat cards").
// kind: in (green edge), out (amber edge), net (dark edge)
export function Kpi({ label, value, sub, kind, tone, lines }) {
  return (
    <div className={'v2-kpi' + (kind ? ' ' + kind : '')}>
      <span className="v2-kpi-l">{label}</span>
      <span className={'v2-kpi-v' + (tone ? ' ' + tone : '')}>{value}</span>
      {sub && <span className={'v2-kpi-s' + (tone ? ' ' + tone : '')}>{sub}</span>}
      {lines && lines.length > 0 && (
        <div className="v2-kpi-lines">
          {lines.map(([l, v, cls]) => <div key={l}><span>{l}</span><span className={cls || ''}>{v}</span></div>)}
        </div>
      )}
    </div>
  );
}
export const Kpis = ({ children }) => <div className="v2-kpis">{children}</div>;

// "Expense breakdown": each line with its amount and a thin bar, largest first
export function Breakdown({ rows, total, kind = 'amber', title, empty = 'Nothing in this period.', foot }) {
  const max = total || Math.max(0, ...rows.map(([, v]) => Math.abs(v)));
  return (
    <div className="v2-brk">
      {title && <div className="v2-lab">{title}</div>}
      {rows.length === 0 && <Muted>{empty}</Muted>}
      {rows.map(([label, v, sub]) => (
        <div key={label} className="v2-brk-r">
          <div className="v2-brk-h"><span>{label}</span><strong className="v2-num">{rs(v)}</strong></div>
          <div className="v2-brk-t"><i className={kind} style={{ width: `${max > 0 ? Math.max(1, Math.round((Math.abs(v) / max) * 100)) : 0}%` }} /></div>
          {sub && <div className="v2-muted" style={{ fontSize: 11 }}>{sub}</div>}
        </div>
      ))}
      {foot}
    </div>
  );
}

// Revenue / Expenses / Net in a row (inside the segment cards)
export const Trio = ({ inc, exp }) => (
  <div className="v2-trio">
    <div><span className="v2-kpi-l">Revenue</span><strong className="v2-num v2-green">{rs(inc)}</strong></div>
    <div><span className="v2-kpi-l">Expenses</span><strong className="v2-num">{rs(exp)}</strong></div>
    <div><span className="v2-kpi-l">Net</span><strong className={'v2-num ' + (inc - exp >= 0 ? 'v2-green' : 'v2-red')}>{rs(inc - exp)}</strong></div>
  </div>
);

const SEV_LABEL = { high: 'Important', medium: 'Worth a look', low: 'For information' };
export function FlagList({ flags, none = 'Nothing stands out from your recent records.' }) {
  if (!flags.length) return <Muted>{none}</Muted>;
  return (
    <div className="v2-flags">
      {flags.map((f, i) => (
        <div key={i} className={'v2-flag ' + f.severity}>
          <span className="v2-flag-a">{f.area} · {SEV_LABEL[f.severity]}</span>
          <span>{f.text}</span>
        </div>
      ))}
    </div>
  );
}

export function Forecast({ label, value, up, note }) {
  return (
    <div className="v2-fc">
      <span className="v2-kpi-l">Next month forecast · {label}</span>
      <span className="v2-kpi-v">{value} <span className={up ? 'v2-green' : 'v2-red'} aria-label={up ? 'trend up' : 'trend down'}>{up ? '▲' : '▼'}</span></span>
      <Muted>{note || 'From the trend and the average of the last 3 months. A simple projection, not a promise.'}</Muted>
    </div>
  );
}

const arrow = (v) => (v == null ? '' : `${v >= 0 ? '▲' : '▼'} ${Math.abs(v).toFixed(1)}%`);

// The old YOY tabs: three calendar years side by side, then month by month.
// segments: chips to switch business (Overview); kg: show leaf (Tea)
export function YearOnYear({ business: fixed, segments, kg }) {
  const { books } = useData();
  const [seg, setSeg] = useState(fixed || 'all');
  const business = fixed || seg;
  const y = useMemo(() => yearOnYear(books, business), [books, business]);
  const isHome = business === 'home';
  const colors = ['#9AA59D', SERIES[1], SERIES[0]];
  const series = (get) => y.years.map((yr, i) => ({ key: yr.label, name: yr.label + (yr.partial ? ' (so far)' : ''), color: colors[i], get: (r) => get(r.vals[i]) }));
  const rows = y.monthNames.map((name, mi) => ({ label: name, long: name, vals: y.years.map((yr) => yr.months[mi]) }));
  const monthTable = (get, f) => ({ head: ['Month', ...y.years.map((yr) => ({ label: yr.label, r: 1 }))], rows: rows.map((r) => [r.long, ...r.vals.map((v) => (v[get] == null ? '—' : f(v[get])))]) });
  const kgF = (v) => `${Math.round(v).toLocaleString('en-IN')} kg`;
  return (
    <>
      {segments && <Chips small scroll label="Business" options={[['all', 'All'], ['tea', 'Tea'], ['rental', 'Rentals'], ['home', 'Homes']]} value={seg} onChange={setSeg} />}
      <Muted>Calendar years, January to December. The current year runs to today, so it is not yet complete.</Muted>
      <div className="v2-yoy">
        {y.years.map((yr) => (
          <Card key={yr.label} title={`${yr.label}${yr.partial ? ' (so far)' : ''}`}>
            {!isHome && <div className="v2-yoy-r"><span>Revenue</span><strong className="v2-num v2-green">{rs(yr.income)}</strong><em>{yr.vs && arrow(yr.vs.income)}</em></div>}
            <div className="v2-yoy-r"><span>{isHome ? 'Spent' : 'Expenses'}</span><strong className="v2-num">{rs(yr.costs)}</strong><em>{yr.vs && arrow(yr.vs.costs)}</em></div>
            {!isHome && <div className="v2-yoy-r"><span>Net</span><strong className={'v2-num ' + (yr.profit >= 0 ? 'v2-green' : 'v2-red')}>{rs(yr.profit)}</strong><em>{yr.vs && arrow(yr.vs.profit)}</em></div>}
            {kg && <div className="v2-yoy-r"><span>Net leaf</span><strong className="v2-num">{kgF(yr.kg)}</strong><em>{yr.vs && arrow(yr.vs.kg)}</em></div>}
            {!isHome && yr.income > 0 && <Muted>Margin {pct(yr.profit, yr.income)}</Muted>}
          </Card>
        ))}
      </div>
      <div className="v2-two">
        {!isHome && (
          <ChartCard title="Revenue by month, year on year" table={monthTable('income', rs)}>
            <Columns rows={rows} format={rs} series={series((v) => v.income || 0)} />
          </ChartCard>
        )}
        <ChartCard title={isHome ? 'Spent by month, year on year' : 'Net by month, year on year'} table={monthTable(isHome ? 'costs' : 'profit', rs)}>
          <Columns rows={rows} format={rs} signed={!isHome} series={series((v) => (isHome ? v.costs : v.profit) || 0)} />
        </ChartCard>
        {kg && (
          <ChartCard title="Net leaf by month, year on year" table={monthTable('kg', kgF)}>
            <Columns rows={rows} format={kgF} series={series((v) => v.kg || 0)} />
          </ChartCard>
        )}
      </div>
      <Card title="By type, year on year">
        <Table head={['', ...y.years.map((yr) => ({ label: yr.label, r: 1 }))]}
          rows={[...new Set(y.years.flatMap((yr) => yr.byCat.map(([c]) => c)))].map((c) => ({
            key: c, cells: [c, ...y.years.map((yr) => { const hit = yr.byCat.find(([k]) => k === c); return hit ? rs(Math.abs(hit[1])) : '—'; })],
          }))}
          empty="Nothing recorded in these years." />
      </Card>
    </>
  );
}

export const monthName = (mk) => fmtMonth(mk);
