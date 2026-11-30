// Small SVG charts for Reports → Charts. No chart library: plain SVG sized to
// its box (measured, so text stays the same size on a phone and a monitor).
// Rules kept: one y-axis per chart, thin marks with rounded data ends, a 2px gap
// between bars, recessive grid, selective labels, a legend for 2+ series, a
// tooltip on every mark (pointer and keyboard), and a table view for every chart.
import React, { useEffect, useRef, useState } from 'react';
import { Card, Table, Muted } from './kit';

// reference categorical order (validated: CVD-safe on adjacent pairs, light surface)
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600'];
export const NEG = '#ec4647'; // the other pole of the blue ↔ red diverging pair
const GRID = '#E7EBE6';
const INK = '#1A211C';
const MUTED = '#55605A';
const SURFACE = '#ffffff';

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

// compact numbers for axis ticks: 950, 12k, 1.5L (lakh), 2.3Cr
export function compact(n) {
  const a = Math.abs(n);
  const s = n < 0 ? '−' : '';
  if (a >= 1e7) return `${s}${+(a / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${s}${+(a / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${s}${+(a / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k`;
  return `${s}${+a.toFixed(a < 10 ? 1 : 0)}`;
}

// 3–5 round tick values covering [lo, hi]
export function niceTicks(lo, hi, count = 4, zero = true) {
  const min = zero ? Math.min(0, lo) : lo;
  const max = zero ? Math.max(0, hi) : hi;
  if (max === min) return [0, 1];
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 0.001; v += step) out.push(+v.toFixed(10));
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + step);
  return out;
}

// a bar with 4px rounded corners at its data end only
function barPath(x, w, y0, y1) {
  const h = Math.abs(y1 - y0);
  if (h < 0.5) return '';
  const r = Math.min(4, w / 2, h);
  if (y1 < y0) return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
  return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 - r}V${y0}Z`;
}

function Tip({ x, w, children }) {
  if (x == null) return null;
  const left = Math.max(4, Math.min(x - 90, w - 234));
  return <div className="v2-ctip" style={{ left }} role="status">{children}</div>;
}
const TipRow = ({ color, line, value, name }) => (
  <div className="v2-ctip-row">
    <svg width="14" height="10" aria-hidden="true">{line ? <line x1="0" y1="5" x2="14" y2="5" stroke={color} strokeWidth="2" /> : <rect x="2" y="1" width="10" height="8" rx="2" fill={color} />}</svg>
    <strong>{value}</strong><span>{name}</span>
  </div>
);

export function Legend({ items, line }) {
  return (
    <div className="v2-legend">
      {items.map((it) => (
        <span key={it.name}>
          <svg width="14" height="10" aria-hidden="true">{line ? <line x1="0" y1="5" x2="14" y2="5" stroke={it.color} strokeWidth="2" /> : <rect x="2" y="1" width="10" height="8" rx="2" fill={it.color} />}</svg>
          {it.name}
        </span>
      ))}
    </div>
  );
}

// A chart in a card, with a "Table" button that shows the same numbers as a table.
export function ChartCard({ title, note, table, children, empty }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card title={title} right={table && !empty && <button type="button" className="v2-link" onClick={() => setAsTable((x) => !x)}>{asTable ? 'Chart' : 'Table'}</button>}>
      {empty ? <Muted>{empty}</Muted> : asTable ? <Table head={table.head} rows={table.rows.map((cells, i) => ({ key: i, cells }))} /> : children}
      {note && !empty && <Muted>{note}</Muted>}
    </Card>
  );
}

const PAD = { l: 40, r: 8, t: 18, b: 22 };

// Vertical bars, one per month. `series` of 1 gives plain columns; 2–3 sit side by side.
// `signed`: one series that can go below zero (blue above, red below).
export function Columns({ rows, series, format, height = 180, signed }) {
  const [ref, w] = useWidth();
  const [hov, setHov] = useState(null);
  const vals = rows.flatMap((r) => series.map((s) => s.get(r) || 0));
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals));
  const lo = ticks[0]; const hi = ticks[ticks.length - 1];
  const pw = Math.max(0, w - PAD.l - PAD.r); const ph = height - PAD.t - PAD.b;
  const y = (v) => PAD.t + ph - ((v - lo) / (hi - lo)) * ph;
  const band = rows.length ? pw / rows.length : 0;
  const groupW = Math.min(band * 0.72, 18 * series.length + 2 * (series.length - 1));
  const barW = Math.max(1, (groupW - 2 * (series.length - 1)) / series.length);
  const every = Math.max(1, Math.ceil(rows.length / Math.max(1, Math.floor(pw / 44))));
  // label only the largest bar of a single-series chart
  let peak = -1;
  if (series.length === 1) { let best = -Infinity; rows.forEach((r, i) => { const v = Math.abs(series[0].get(r) || 0); if (v > best) { best = v; peak = i; } }); }
  return (
    <div ref={ref} className="v2-chart">
      {series.length > 1 && <Legend items={series} />}
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={series.map((s) => s.name).join(', ')}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#BFC7BF' : GRID} strokeWidth="1" />
              <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={MUTED}>{compact(t)}</text>
            </g>
          ))}
          {rows.map((r, i) => {
            const cx = PAD.l + band * i + band / 2;
            const x0 = cx - groupW / 2;
            return (
              <g key={r.mk || i}>
                {series.map((s, k) => {
                  const v = s.get(r) || 0;
                  const color = signed && v < 0 ? NEG : s.color;
                  return <path key={s.key} d={barPath(x0 + k * (barW + 2), barW, y(0), y(v))} fill={color} opacity={hov == null || hov === i ? 1 : 0.55} />;
                })}
                {i % every === 0 && <text x={cx} y={height - 6} textAnchor="middle" fontSize="11" fill={MUTED}>{r.label}</text>}
                {i === peak && (series[0].get(r) || 0) !== 0 && band > 26 && (
                  <text x={cx} y={(series[0].get(r) > 0 ? y(series[0].get(r)) - 5 : y(series[0].get(r)) + 13)} textAnchor="middle" fontSize="11" fontWeight="600" fill={INK}>{compact(series[0].get(r))}</text>
                )}
                <rect x={PAD.l + band * i} y={PAD.t} width={band} height={ph} fill="transparent" tabIndex={0}
                  aria-label={`${r.long || r.label}: ${series.map((s) => `${s.name} ${format(s.get(r) || 0)}`).join(', ')}`}
                  onPointerEnter={() => setHov(i)} onPointerMove={() => setHov(i)} onPointerLeave={() => setHov(null)} onFocus={() => setHov(i)} onBlur={() => setHov(null)} />
              </g>
            );
          })}
        </svg>
      )}
      {hov != null && rows[hov] && (
        <Tip x={PAD.l + band * hov + band / 2} w={w}>
          <div className="v2-ctip-t">{rows[hov].long || rows[hov].label}</div>
          {series.map((s) => { const v = s.get(rows[hov]) || 0; return <TipRow key={s.key} color={signed && v < 0 ? NEG : s.color} value={format(v)} name={s.name} />; })}
        </Tip>
      )}
    </div>
  );
}

// Lines over months (gaps where a month has no value). Crosshair snaps to the nearest month.
export function Lines({ months, series, format, height = 190 }) {
  const [ref, w] = useWidth();
  const [hov, setHov] = useState(null);
  const vals = series.flatMap((s) => s.values).filter((v) => v != null);
  if (!vals.length) return <Muted>No numbers in this period.</Muted>;
  const vmin = Math.min(...vals); const vmax = Math.max(...vals);
  const spread = vmax - vmin || Math.max(1, vmax * 0.1);
  const ticks = niceTicks(Math.max(0, vmin - spread * 0.15), vmax + spread * 0.15, 4, false);
  const lo = ticks[0]; const hi = ticks[ticks.length - 1];
  const showEnd = w >= 480 && series.length <= 4;
  const right = showEnd ? Math.min(110, 12 + Math.max(...series.map((s) => s.name.length)) * 6.5) : PAD.r + 4;
  const pw = Math.max(0, w - PAD.l - right); const ph = height - PAD.t - PAD.b;
  const x = (i) => PAD.l + (months.length > 1 ? (pw * i) / (months.length - 1) : pw / 2);
  const y = (v) => PAD.t + ph - ((v - lo) / (hi - lo || 1)) * ph;
  const every = Math.max(1, Math.ceil(months.length / Math.max(1, Math.floor(pw / 44))));
  const path = (vs) => { let d = ''; let pen = false; vs.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i)},${y(v)}`; pen = true; }); return d; };
  // end labels: last value of each series, nudged apart so they never overlap
  const ends = series.map((s) => { let i = s.values.length - 1; while (i >= 0 && s.values[i] == null) i -= 1; return { s, i, yy: i >= 0 ? y(s.values[i]) : null }; }).filter((e) => e.i >= 0).sort((a, b) => a.yy - b.yy);
  ends.forEach((e, k) => { if (k && e.yy - ends[k - 1].yy < 13) e.yy = ends[k - 1].yy + 13; });
  const onMove = (ev) => {
    const box = ev.currentTarget.getBoundingClientRect();
    const px = ev.clientX - box.left;
    const i = months.length > 1 ? Math.round(((px - PAD.l) / pw) * (months.length - 1)) : 0;
    setHov(Math.max(0, Math.min(months.length - 1, i)));
  };
  return (
    <div ref={ref} className="v2-chart">
      {series.length > 1 && <Legend items={series} line />}
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={series.map((s) => s.name).join(', ')}
          onPointerMove={onMove} onPointerLeave={() => setHov(null)} tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'ArrowRight') setHov((h) => Math.min(months.length - 1, h == null ? 0 : h + 1)); if (e.key === 'ArrowLeft') setHov((h) => Math.max(0, h == null ? months.length - 1 : h - 1)); }}
          onBlur={() => setHov(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={PAD.l + pw} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth="1" />
              <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={MUTED}>{compact(t)}</text>
            </g>
          ))}
          {months.map((m, i) => i % every === 0 && <text key={m.mk} x={x(i)} y={height - 6} textAnchor="middle" fontSize="11" fill={MUTED}>{m.label}</text>)}
          {hov != null && <line x1={x(hov)} x2={x(hov)} y1={PAD.t} y2={PAD.t + ph} stroke="#BFC7BF" strokeWidth="1" />}
          {series.map((s) => <path key={s.key} d={path(s.values)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />)}
          {series.map((s) => s.values.map((v, i) => (v != null && (i === hov || (s.values[i - 1] == null && s.values[i + 1] == null))
            ? <circle key={`${s.key}-${i}`} cx={x(i)} cy={y(v)} r="4" fill={s.color} stroke={SURFACE} strokeWidth="2" /> : null)))}
          {showEnd && ends.map((e) => <text key={e.s.key} x={PAD.l + pw + 8} y={e.yy + 4} fontSize="11" fill={INK}>{e.s.name}</text>)}
        </svg>
      )}
      {hov != null && (
        <Tip x={x(hov)} w={w}>
          <div className="v2-ctip-t">{months[hov].long}</div>
          {series.map((s) => <TipRow key={s.key} line color={s.color} value={s.values[hov] == null ? '—' : format(s.values[hov])} name={s.name} />)}
        </Tip>
      )}
    </div>
  );
}

// Ranked horizontal bars: one per field / agent / worker / cost. The value is
// written at the end of every bar (a short ranked list reads like a table).
export function Bars({ rows, format, color = SERIES[0], max = 10 }) {
  const shown = rows.slice(0, max);
  const rest = rows.slice(max);
  const top = Math.max(...shown.map((r) => Math.abs(r.value)), 0);
  if (!shown.length) return <Muted>No numbers in this period.</Muted>;
  return (
    <div className="v2-hbarlist">
      {shown.map((r) => (
        <div key={r.key} className="v2-hbar" title={`${r.name}: ${format(r.value)}`}>
          <span className="v2-hbar-n">{r.name}</span>
          <span className="v2-hbar-t"><span style={{ width: `${top > 0 ? Math.max(1.5, (Math.abs(r.value) / top) * 100) : 0}%`, background: r.value < 0 ? NEG : color }} /></span>
          <strong className="v2-hbar-v">{format(r.value)}</strong>
        </div>
      ))}
      {rest.length > 0 && <Muted>And {rest.length} more, in the table.</Muted>}
    </div>
  );
}
