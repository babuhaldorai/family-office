import { buildBooks } from './books';
import { sampleData, SAMPLE_TODAY } from './sample';
import { paymentOps, deliveryOps } from '../data/actions';
import { photosOf, photoBadge } from './photos';
import { harvestTodoOps } from './todos';
import { fmtMomentIST } from './util';

const raw = sampleData();
const b = buildBooks(raw, SAMPLE_TODAY);
const worker = b.workers.find((w) => w.active !== false);
const pay = { kind: 'advance', partyId: worker.id, date: SAMPLE_TODAY, amount: '500', mode: 'cash', by: 'Ragu' };
const two = [{ path: 'payments/2026-11/a.jpg', at: '2026-11-20T10:10:00.000Z', by: 'Ragu' }, { path: 'payments/2026-11/b.jpg', at: '2026-11-22T09:40:00.000Z', by: 'Mom' }];

describe('photos on payments and harvests', () => {
  test('a payment keeps several photos, each with when and who', () => {
    const res = paymentOps({ ...pay, photos: two }, b);
    expect(res.error).toBeUndefined();
    expect(res.ops[0].data.photos).toEqual(two);
    expect('photos' in paymentOps({ ...pay, photos: [] }, b).ops[0].data).toBe(false);
  });
  test('a photo saved the old way is read as the first photo, and kept when the entry is saved again', () => {
    const old = { id: 'p-old', ...pay, amount: 500, expected: 500, photoPath: 'payments/2026-11/old.jpg' };
    expect(photosOf(old)).toEqual([{ path: 'payments/2026-11/old.jpg', at: '' }]);
    const bk = buildBooks({ ...raw, entries: [...raw.entries, old] }, SAMPLE_TODAY);
    const res = paymentOps({ ...pay, id: 'p-old' }, bk);
    expect(res.ops[0].data.photos.map((p) => p.path)).toEqual(['payments/2026-11/old.jpg']);
    expect('photoPath' in res.ops[0].data).toBe(false);
  });
  test('lists show only a camera when there is a photo', () => {
    expect(photoBadge({})).toBe('');
    expect(photoBadge({ photos: [two[0]] })).toBe('📷');
    expect(photoBadge({ photos: two })).toBe('📷');
    expect(photoBadge({ slipPath: 'slips/x.jpg' })).toBe('📷');
    // 22 Nov 09:40 UTC is 3:10 pm in India (shown on the entry itself)
    expect(fmtMomentIST('2026-11-22T09:40:00.000Z')).toBe('22 Nov 2026, 3:10 pm');
  });
  test('a harvest keeps several slip photos', () => {
    const d = b.deliveries[b.deliveries.length - 1];
    const form = { id: d.id, date: d.date, fieldId: d.fieldId, agentId: d.agentId, bags: d.bags.map((x) => ({ kg: x.kg, workerId: x.workerId })), bagDed: d.bagDed, waterDed: d.waterDed, otherDed: d.otherDed, dayWork: d.dayWork, photos: two };
    const res = deliveryOps(form, b);
    expect(res.error).toBeUndefined();
    expect(res.ops[0].data.photos).toEqual(two);
  });
});

describe('to-dos from a harvest', () => {
  const ctx = { deliveryId: 'd9', fieldId: 'f1', fieldName: 'Road field', date: '2026-11-21', nameOf: (id) => ({ w1: 'Lakshmi' }[id] || ''), by: 'Owner', today: '2026-11-22', newId: (() => { let n = 0; return () => `n${++n}`; })() };
  test('each to-do becomes a note for the chosen person, naming the field, day and worker, linked to the harvest', () => {
    const ops = harvestTodoOps([{ text: ' Check the deduction ', who: 'Ragu', workerId: 'w1' }, { text: 'Buy bags', who: 'Owner', workerId: '' }, { text: '  ', who: 'Mom' }], ctx);
    expect(ops).toHaveLength(2);
    expect(ops[0].data).toMatchObject({ kind: 'todo', text: 'Check the deduction', assignee: 'Ragu', about: 'Harvest · Road field · Sat 21 Nov · Lakshmi', link: '/harvest/d9', fieldId: 'f1', workerId: 'w1', done: false, date: '2026-11-22' });
    expect(ops[1].data.about).toBe('Harvest · Road field · Sat 21 Nov');
  });
});

describe('a different per-kg rate on one harvest', () => {
  const d = b.deliveries[b.deliveries.length - 1];
  const pickers = [...new Set(d.bags.map((x) => x.workerId))];
  const wid = pickers[0];
  const base = { id: d.id, date: d.date, fieldId: d.fieldId, agentId: d.agentId, bags: d.bags.map((x) => ({ kg: x.kg, workerId: x.workerId })), bagDed: d.bagDed, waterDed: d.waterDed, otherDed: d.otherDed, dayWork: [] };
  test('is saved for that worker only, with the reason, and the wage uses it', () => {
    const res = deliveryOps({ ...base, special: [{ workerId: wid, kgRate: '7', reason: 'Steep slope' }] }, b);
    expect(res.error).toBeUndefined();
    const saved = res.ops[0].data;
    expect(saved.kgRates[wid]).toBe(7);
    expect(saved.rateNotes).toEqual({ [wid]: 'Steep slope' });
    pickers.slice(1).forEach((other) => expect(saved.kgRates[other]).toBe(d.kgRates?.[other] ?? 6));
    const b2 = buildBooks({ ...raw, deliveries: raw.deliveries.map((x) => (x.id === d.id ? saved : x)) }, SAMPLE_TODAY);
    const w = b2.deliveryById.get(d.id).workers.find((x) => x.workerId === wid);
    expect(w.kgRate).toBe(7);
    expect(w.rateNote).toBe('Steep slope');
  });
  test('needs a reason and a rate above zero', () => {
    expect(deliveryOps({ ...base, special: [{ workerId: wid, kgRate: '7', reason: ' ' }] }, b).error).toMatch(/Say why/);
    expect(deliveryOps({ ...base, special: [{ workerId: wid, kgRate: '0', reason: 'x' }] }, b).error).toMatch(/above ₹0/);
  });
  test('a blank row is ignored, and taking the rate off on edit goes back to the usual rate', () => {
    expect(deliveryOps({ ...base, special: [{ workerId: wid, kgRate: '', reason: '' }] }, b).ops[0].data.rateNotes).toBeUndefined();
    const withSpecial = { ...b.deliveryById.get(d.id), kgRates: { ...d.kgRates, [wid]: 9 }, rateNotes: { [wid]: 'Bonus' } };
    const books2 = { ...b, deliveryById: new Map([...b.deliveryById, [d.id, withSpecial]]) };
    const saved = deliveryOps({ ...base, special: [] }, books2).ops[0].data;
    expect(saved.kgRates[wid]).toBe(6);
    expect(saved.rateNotes).toBeUndefined();
  });
  test('a worker on daily wage that day is not paid per kg, whatever rate was typed', () => {
    const saved = deliveryOps({ ...base, dayWork: [{ workerId: wid, days: '1', dayRate: '500' }], special: [{ workerId: wid, kgRate: '8', reason: 'x' }] }, b).ops[0].data;
    expect(saved.kgRates[wid]).toBe(0);
    expect(saved.rateNotes).toBeUndefined();
  });
});
