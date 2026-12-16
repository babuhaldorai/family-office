import React, { useEffect, useState } from 'react';
import { applyUpdate } from '../serviceWorkerRegistration';
import './v2.css';
import { DataProvider, useData } from './data/DataContext';
import { useRoute, href } from './ui/kit';
import { Icon, LeafBadge } from './ui/Icons';
import Overview from './screens/Overview';
import Insights from './screens/Insights';
import { RentalsPage, HomesPage } from './screens/Estates';
import Harvest from './screens/Harvest';
import Payment from './screens/Payment';
import Tea from './screens/Tea';
import FieldPage from './screens/FieldPage';
import { PurchaseForm, MixForm, ApplyForm } from './screens/Manure';
import WorkerPage from './screens/Worker';
import { Property } from './screens/Property';
import Settings from './screens/Settings';

// The old app's menu (owner's choice, 16 Dec 2026), in the Figma look
const NAV = [['', 'Overview', 'home'], ['tea', 'Tea Plantation', 'tea'], ['rentals', 'Rental Homes', 'rentals'], ['homes', 'Homes & Expenses', 'homes'], ['insights', 'Insights', 'insights']];
const ADMIN = ['admin', 'Admin', 'settings'];
// shorter names for the top bar on a phone
const SHORT = { '': 'Overview', tea: 'Tea', rentals: 'Rentals', homes: 'Homes', insights: 'Insights', admin: 'Admin' };
const TOP = { '': 'Overview', overview: 'Overview', reports: 'Overview', tea: 'Tea Plantation', rentals: 'Rental Homes', homes: 'Homes & Expenses', insights: 'Insights', admin: 'Admin', settings: 'Admin' };
// "Workspace / Overview", "Tea Plantation / Harvest" … in the bar across the top on a computer
const crumbOf = (path, query, books) => {
  const p = path[0] || '';
  const teaPages = { harvest: 'Harvest', field: 'Field', stock: 'Manure', mix: 'Manure', apply: 'Manure', worker: 'Worker' };
  if (teaPages[p]) return ['Tea Plantation', teaPages[p]];
  if (p === 'pay') return [query.from === 'tea' ? 'Tea Plantation' : 'Workspace', 'Payment'];
  if (p === 'property') return [books?.propertyById.get(path[1])?.kind === 'home' ? 'Homes & Expenses' : 'Rental Homes', books?.propertyById.get(path[1])?.name || 'Property'];
  return ['Workspace', TOP[p] || 'Overview'];
};
const sectionOf = (path, books) => {
  const p = path[0] || '';
  if (p === 'harvest' || p === 'field' || p === 'stock' || p === 'mix' || p === 'apply' || p === 'worker') return 'tea';
  if (p === 'property') return books?.propertyById.get(path[1])?.kind === 'home' ? 'homes' : 'rentals';
  if (p === 'overview' || p === 'reports') return ['plan', 'better', 'whatif'].includes(path[1]) ? 'insights' : '';
  if (p === 'settings') return 'admin';
  if (p === 'pay') return '';
  return p;
};

function Shell({ onLogout, onClassic }) {
  const { books, meta, can, demo } = useData();
  const { path, query } = useRoute();
  const [update, setUpdate] = useState(!!window.__swWaiting);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setUpdate(true);
    const net = () => setOnline(navigator.onLine);
    window.addEventListener('v2-update', up); window.addEventListener('online', net); window.addEventListener('offline', net);
    return () => { window.removeEventListener('v2-update', up); window.removeEventListener('online', net); window.removeEventListener('offline', net); };
  }, []);

  if (!books || !meta.loaded) return <div className="v2 v2-center"><div className="v2-h">Family Office</div><div className="v2-muted">Loading…</div></div>;

  // Data entry is deliberately not allowed to read the money collections
  const denied = can.money ? (meta.failed || []).filter(([, code]) => /permission/i.test(String(code))) : [];
  if (denied.length) {
    return (
      <div className="v2 v2-center">
        <div className="v2-h">Almost there</div>
        <div style={{ maxWidth: 520 }}>The new screens are installed, but the database has not been told to allow them yet. The updated security rules in the project file <strong>firestore.rules</strong> need to be published once in the Firebase console (Firestore Database → Rules).</div>
        <div className="v2-muted">Blocked: {denied.map(([c]) => c).join(', ')}</div>
        {onClassic && <button type="button" className="v2-btn sec" onClick={onClassic}>Open the old app meanwhile</button>}
        {onLogout && <button type="button" className="v2-link" onClick={onLogout}>Sign out</button>}
      </div>
    );
  }

  const section = sectionOf(path, books);
  const nav = [...(can.money ? NAV : NAV.filter(([k]) => k === '' || k === 'tea')), ADMIN];
  // a payment opened from Tea belongs to Tea; other payments belong to no menu item
  const here = path[0] === 'pay' ? (query.from === 'tea' ? 'tea' : 'pay') : section;
  const isOn = (k) => here === k;
  const crumb = crumbOf(path, query, books);
  const status = meta.pending ? `${meta.pending} waiting to sync` : demo ? 'Sample data' : 'Everything is saved';
  let screen;
  switch (path[0] || '') {
    case '': screen = <Overview tab="dashboard" query={query} />; break;
    case 'overview': screen = <Overview key={path[1]} tab={path[1]} query={query} />; break;
    // Reports live on Overview; Plan ahead, Do better and Wage what-if on Insights
    case 'reports':
      screen = ['plan', 'better', 'whatif'].includes(path[1]) ? <Insights tab={path[1]} />
        : path[1] === 'entries' ? <Overview key="entries" tab="entries" query={query} />
          : <Overview key="reports" tab="reports" sub={path[1]} query={query} />;
      break;
    case 'insights': screen = <Insights tab={path[1]} />; break;
    case 'harvest': screen = <Harvest key={path[1] || 'new'} id={path[1]} query={query} />; break;
    case 'pay': screen = <Payment key={query.entry || JSON.stringify(query)} query={query} />; break;
    case 'tea': screen = <Tea tab={path[1]} />; break;
    case 'field': screen = <FieldPage key={path[1] + (query.add || '') + (query.edit || '')} id={path[1]} tab={path[2]} query={query} />; break;
    case 'stock': screen = <PurchaseForm key={path[1] || 'new'} id={path[1]} />; break;
    case 'mix': screen = <MixForm key={path[1] || 'new'} id={path[1]} />; break;
    case 'apply': screen = <ApplyForm key={(path[1] || 'new') + (query.field || '')} groupId={path[1]} query={query} />; break;
    case 'worker': screen = <WorkerPage key={path[1]} id={path[1]} />; break;
    case 'rentals': screen = <RentalsPage tab={path[1]} />; break;
    case 'homes': screen = <HomesPage tab={path[1]} />; break;
    case 'property': screen = <Property key={path[1]} id={path[1]} />; break;
    case 'admin': case 'settings': screen = <Settings section={path[1]} onLogout={onLogout} onClassic={onClassic} />; break;
    default: screen = <Overview tab="dashboard" query={query} />;
  }

  return (
    <div className="v2">
      {update && <button type="button" className="v2-banner" style={{ display: 'block', width: '100%', border: 0, cursor: 'pointer' }} onClick={applyUpdate}>A new version of the app is ready. Tap to update.</button>}
      {!demo && !online && <div className="v2-banner">No internet. You can keep entering; it will be sent when the connection returns.</div>}
      {meta.pending > 0 && <div className="v2-banner">{meta.pending} {meta.pending === 1 ? 'entry is' : 'entries are'} waiting to be sent.</div>}
      {can.money && !books.ok && <a className="v2-banner red" style={{ display: 'block' }} href={href('/admin/checks')}>Some totals do not agree. Tap to see which.</a>}
      <header className="v2-mhead">
        <div className="v2-mbrand"><span className="v2-wordmark"><LeafBadge />Family Office</span><span className="v2-mstatus">{status}</span></div>
        <nav className="v2-mnav" aria-label="Main">
          {nav.map(([k, l, ic]) => <a key={k} href={href('/' + k)} className={isOn(k) ? 'on' : ''} aria-current={isOn(k) ? 'page' : undefined}><Icon name={ic} size={15} />{SHORT[k] || l}</a>)}
        </nav>
      </header>
      <div className="v2-shell">
        <nav className="v2-side" aria-label="Main">
          <div className="v2-wordmark"><LeafBadge />Family Office</div>
          <div className="v2-sidelab">Workspace</div>
          {nav.map(([k, l, ic]) => <a key={k} href={href('/' + k)} className={isOn(k) ? 'on' : ''} aria-current={isOn(k) ? 'page' : undefined}><Icon name={ic} />{l}</a>)}
          <div className="foot">
            {can.money && <span className={books.ok ? 'ok' : 'bad'}>{books.ok ? '✓  All totals agree' : '!  Totals need a look'}</span>}
            <span>{status}</span>
          </div>
        </nav>
        <main className="v2-main">
          <div className="v2-bar"><span>{crumb[0]}  /  {crumb[1]}</span><span className="v2-bar-r">Estate workspace</span></div>
          {screen}
        </main>
      </div>
    </div>
  );
}

export default function V2App({ store, user, role, demo, fixedToday, onLogout, onClassic }) {
  return (
    <DataProvider store={store} user={user} role={role} demo={demo} fixedToday={fixedToday}>
      <Shell onLogout={onLogout} onClassic={onClassic} />
    </DataProvider>
  );
}
