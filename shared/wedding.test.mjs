import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weddingRequest, createWedding, joinLink, FUNCTIONS } from './wedding.mjs';

const base = { couple: ['Riya', 'Dev'], city: 'Goa', from: '2026-12-03', to: '2026-12-05', functions: [], couplePhones: [] };

test('dates are IST: from midnight on the first day to 11:59 PM on the last', () => {
  const r = weddingRequest(base);
  assert.equal(r.startsAt, '2026-12-02T18:30:00.000Z');
  assert.equal(r.endsAt, '2026-12-05T18:29:00.000Z');
});
test('a missing "to" means a one-day Wedding', () => {
  assert.equal(weddingRequest({ ...base, to: '' }).endsAt, '2026-12-03T18:29:00.000Z');
});
test('each function keeps its IST time and venue; untimed ones send no startsAt', () => {
  const r = weddingRequest({ ...base, functions: [{ name: 'Haldi', at: '2026-12-03T10:30', venue: ' Beach lawn ' }, { name: 'Pheras' }] });
  assert.deepEqual(r.functions, [{ name: 'Haldi', startsAt: '2026-12-03T05:00:00.000Z', venue: 'Beach lawn' }, { name: 'Pheras', venue: '' }]);
});
test('Couple’s phones: spaces dropped, bare 10-digit numbers get +91, blanks ignored', () => {
  assert.deepEqual(weddingRequest({ ...base, couplePhones: ['+91 98111 11111', '9822222222', ' '] }).couplePhones, ['+919811111111', '+919822222222']);
});
test('refuses with the field name', () => {
  for (const [form, field] of [
    [{ ...base, couple: ['Riya', ' '] }, 'couple'], [{ ...base, city: '' }, 'city'], [{ ...base, from: '3 Dec' }, 'from'],
    [{ ...base, to: '2026-12-01' }, 'to'], [{ ...base, from: '2026-02-31', to: '' }, 'from'], [{ ...base, to: '2026-12-20' }, 'to'],
    [{ ...base, functions: [{ name: 'Haldi', at: '2026-12-03T25:99' }] }, 'functions'], [{ ...base, couplePhones: ['12'] }, 'couplePhones'], [{ ...base, functions: [{ name: 'Brunch' }] }, 'functions'],
  ]) assert.throws(() => weddingRequest(form), (e) => e.field === field, field);
});
test('the functions offered are the ones the backend knows', () => {
  assert.ok(['Haldi', 'Mehendi', 'Sangeet', 'Pheras', 'Reception'].every((f) => FUNCTIONS.includes(f)));
  assert.equal(FUNCTIONS.length, 16);
});
test('createWedding calls createCelebration then issueGatePasses, returning the Card code and personal codes', async () => {
  const calls = [];
  const call = async (name, data) => { calls.push([name, data]); return name === 'createCelebration' ? { id: 'w1' } : { cardCode: 'CARD2345', codes: ['ABCDEFGH'] }; };
  assert.deepEqual(await createWedding(call, base, 3), { id: 'w1', cardCode: 'CARD2345', codes: ['ABCDEFGH'] });
  assert.equal(calls[0][0], 'createCelebration');
  assert.deepEqual(calls[1], ['issueGatePasses', { weddingId: 'w1', count: 3 }]);
});
test('join link carries the Pass code', () => {
  assert.equal(joinLink('riya-dev', 'ABCDEFGH'), 'https://sceno.app/join/riya-dev?p=ABCDEFGH');
});
test('a function outside the Wedding dates is refused, naming it', () => {
  assert.throws(() => weddingRequest({ ...base, functions: [{ name: 'Haldi', at: '2026-12-07T10:00' }] }), (e) => e.field === 'functions' && e.fn === 'Haldi');
  assert.doesNotThrow(() => weddingRequest({ ...base, functions: [{ name: 'Haldi', at: '2026-12-05T23:00' }] }));
});

test('a function keeps its Maps pin; a pin that is not an https link is refused', () => {
  const r = weddingRequest({ ...base, functions: [{ name: 'Haldi', venue: 'Lawn', mapLink: ' https://maps.app.goo.gl/abc123 ' }] });
  assert.deepEqual(r.functions, [{ name: 'Haldi', venue: 'Lawn', mapLink: 'https://maps.app.goo.gl/abc123' }]);
  assert.throws(() => weddingRequest({ ...base, functions: [{ name: 'Haldi', mapLink: 'Leela Palace' }] }), (e) => e.field === 'map' && e.fn === 'Haldi');
});
