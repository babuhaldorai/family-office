import React, { useMemo, useState } from 'react';
import { useData } from '../data/DataContext';
import { Card, Row, Tag, Text, Btn, Muted, Select, href } from '../ui/kit';
import { fmtDate, addDays, periodFor, uid, inr } from '../core/util';
import { ideasForHome } from '../core/planner';
import contours from '../ui/art/contours.svg';
import { daysBetween } from '../core/util';

export function TodoBody() {
  const { books, today, can, run, user } = useData();
  const [note, setNote] = useState('');
  const [forWho, setForWho] = useState('');
  // which person's items this device shows; remembered on the device
  const [me, setMeState] = useState(() => { try { return window.localStorage.getItem('fo-me') || ''; } catch (e) { return ''; } });
  const setMe = (v) => { setMeState(v); try { window.localStorage.setItem('fo-me', v); } catch (e) { /* private window */ } };
  const month = useMemo(() => books.pnl(periodFor('month', today)), [books, today]);
  const ideas = useMemo(() => (can.money ? ideasForHome(books) : []), [books, can.money]);
  // a different idea each day; "Another idea" steps through the rest
  const [shift, setShift] = useState(0);
  const idea = ideas.length ? ideas[(daysBetween('2026-01-01', today) + shift) % ideas.length] : null;
  const ideaLink = (t) => (t.link?.field ? href('/field/' + t.link.field) : t.link?.property ? href('/property/' + t.link.property) : t.link?.entries ? href('/reports/entries', t.link.entries) : t.link?.tab ? href('/reports/' + t.link.tab) : href('/reports/better'));

  const allTodos = books.notes.filter((n) => n.kind === 'todo' && !n.done).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const todos = allTodos.filter((n) => !me || !n.assignee || n.assignee === me);
  // days in the last three with no harvest and not marked "no harvest"
  const skipped = new Set(books.notes.filter((n) => n.kind === 'noharvest').map((n) => n.date));
  const harvested = new Set(books.deliveries.map((d) => d.date));
  const missing = books.deliveries.length && books.settings.remindHarvest !== false ? [1, 2, 3].map((k) => addDays(today, -k)).filter((d) => !harvested.has(d) && !skipped.has(d)) : [];

  const addNote = () => {
    if (!note.trim()) return;
    run({ ops: [{ col: 'notes', id: uid(), data: { kind: 'todo', text: note.trim(), date: today, done: false, by: user?.displayName || '', assignee: forWho || undefined } }] }, forWho ? `Added for ${forWho}` : 'Kept for later');
    setNote('');
  };
  const linkFor = (a) => {
    if (a.type === 'agent') return href('/pay', { type: 'agent', party: a.partyId });
    if (a.type === 'workers') return href('/tea/people');
    if (a.type === 'tenancy') return href('/pay', { type: 'tenant', tenancy: a.tenancyId });
    if (a.type === 'field') return href('/field/' + a.fieldId + '/lease');
    if (a.type === 'property') return href('/property/' + a.propertyId);
    if (a.type === 'bills') return href('/pay', { type: 'bill' });
    return href('/');
  };
  const empty = !books.people.length && !books.fields.length && !books.deliveries.length;

  const todoRow = (key, text, sub, link, linkLabel, actLabel, act) => (
    <div key={key} className="v2-row v2-todo">
      <span style={{ minWidth: 0 }}><span className="v2-todo-t">{text}</span><div className="v2-muted">{sub}</div></span>
      <span className="v2-todo-a">
        <Tag kind="g" to={link}>{linkLabel}</Tag>
        <button type="button" className="v2-btn sec sm" onClick={act}>{actLabel}</button>
      </span>
    </div>
  );

  return (
    <>

      {empty && <GettingStarted />}

      {can.money && !empty && (
        <Card eyebrow title={'This month  /  ' + periodFor('month', today).label} right={<a className="v2-more" href={href('/reports')}>Reports ↗</a>}>
          <div className="v2-tiles">
            <div className="v2-tile soft"><span className="v2-tile-l">Money in</span><span className="v2-tile-v">{inr(Math.round(month.cashIn))}</span></div>
            <div className="v2-tile soft"><span className="v2-tile-l">Money out</span><span className="v2-tile-v">{inr(Math.round(month.cashOut))}</span></div>
            <div className="v2-tile soft hl"><span className="v2-tile-l">Left</span><span className={'v2-tile-v ' + (month.cashNet >= 0 ? 'g' : 'v2-red')}>{inr(Math.round(month.cashNet))}</span></div>
          </div>
        </Card>
      )}

      <div className="v2-home2">
        <div>
          {can.money && books.attention.length > 0 && (
            <Card title="Needs attention" right={<Tag>{books.attention.length} open</Tag>}>
              {books.attention.map((a) => (
                <Row key={a.id} to={linkFor(a)} left={<strong>{a.title}</strong>} sub={a.sub}
                  right={a.amount != null ? <Tag kind="g">{inr(a.amount)}</Tag> : <Tag kind={a.tag === 'View' ? 'g' : undefined}>{a.tag}</Tag>} />
              ))}
            </Card>
          )}
          {can.money && !empty && books.attention.length === 0 && <Card title="Needs attention"><Muted>Nothing is waiting. All paid up.</Muted></Card>}
          {idea && (
            <Card eyebrow tint title="Idea for today" right={ideas.length > 1 && <button type="button" className="v2-link v2-more" onClick={() => setShift((x) => x + 1)}>Another idea ↻</button>}>
              <strong className="v2-idea-t">{idea.title}</strong>
              {idea.value ? <span><Tag kind="g">About {inr(idea.value)} a year</Tag></span> : null}
              <div className="v2-idea-x">{idea.text}</div>
              <a className="v2-more" href={ideaLink(idea)}>See what this is based on ↗</a>
            </Card>
          )}
        </div>
        <div>
          {can.harvest && (
            <Card title="To do" right={(
              <span style={{ width: 150 }}><Select aria-label="Whose items to show" value={me} onChange={setMe} options={books.handlers.map((h) => [h, `For ${h}`])} placeholder="Everyone's" /></span>
            )}>
              <Text value={note} onChange={setNote} placeholder="Type a note or a question…" aria-label="Quick note" onKeyDown={(e) => { if (e.key === 'Enter') addNote(); }} />
              <div style={{ display: 'flex', gap: 8 }}>
                <Select aria-label="Who is it for" value={forWho} onChange={setForWho} options={books.handlers.map((h) => [h, `For ${h}`])} placeholder="For anyone" />
                <Btn onClick={addNote}>Add</Btn>
              </div>
              {todos.map((n) => todoRow(n.id, n.text,
                [n.about, n.assignee ? `For ${n.assignee}` : '', n.by ? `from ${n.by}` : '', fmtDate(n.date, { year: false })].filter(Boolean).join(' · '),
                n.link ? '#' + n.link : href('/harvest'), n.link ? 'Open' : 'Log it',
                'Done', () => run({ ops: [{ col: 'notes', id: n.id, patch: { done: true } }] }, 'Marked done')))}
              {me && allTodos.length > todos.length && <Muted>{allTodos.length - todos.length} more for other people. Choose “Everyone's” to see them.</Muted>}
              {missing.map((d) => todoRow(d, `No harvest entered for ${fmtDate(d, { dow: true, year: false })}`, 'Reminder',
                href('/harvest', { date: d }), 'Log it',
                'No harvest', () => run({ ops: [{ col: 'notes', id: 'noharvest-' + d, data: { kind: 'noharvest', date: d } }] })))}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

// The dark green header from the Figma design, as one slim band (owner, 17 Dec 2026:
// the tall version took too much room): date and title on the left, quick buttons on the right.
export function HomeHero({ title = 'Overview' }) {
  const { today, can } = useData();
  return (
    <section className="v2-hero slim">
      <div className="v2-hero-art" aria-hidden="true"><img src={contours} alt="" /></div>
      <div className="v2-hero-title">
        <span className="v2-hero-date">{fmtDate(today, { dow: true })}</span>
        <h1 className="v2-h">{title}</h1>
      </div>
      {can.harvest && (
        <div className="v2-hero-acts">
          <a className="v2-btn sm light" href={href('/harvest')}><span className="v2-long">+ Today's harvest</span><span className="v2-short">+ Harvest</span></a>
          {can.write && <a className="v2-btn sm" href={href('/pay')}>Payment<span className="v2-long"> in or out</span></a>}
          <a className="v2-btn sm" href={href('/tea/maintenance')}>Field work</a>
        </div>
      )}
    </section>
  );
}

export function GettingStarted() {
  const { can } = useData();
  return (
    <Card title="Getting started" hi>
      <div>Nothing has been entered in the new app yet.</div>
      {can.admin && <a className="v2-btn" href={href('/admin/import')}>Bring in the data from the old app</a>}
      <a className="v2-btn sec" href={href('/admin/lists')}>Or add your fields, workers and agents</a>
    </Card>
  );
}
