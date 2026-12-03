// Run: node test.mjs
import assert from 'node:assert/strict';
import { norm, matchLabel, cleanTitle, parseItem, findByTitle } from './search.js';

assert.equal(norm('Café <i>Müller</i> &amp; Co.'), 'cafe muller co');
assert.notEqual(norm('深度学习综述'), '');                      // CJK is kept
assert.equal(matchLabel('!!!', '???'), 'weak');                  // empty vs empty is NOT exact
assert.equal(matchLabel('Deep Learning', 'Deep learning.'), 'exact');
assert.equal(matchLabel('deep learning review', 'Deep learning'), 'possible');
assert.equal(cleanTitle('H<sub>2</sub>O &amp; CO<sub>2</sub>'), 'H2O & CO2');

const sub = parseItem({ DOI: '10.1/x', title: ['Main'], subtitle: ['Sub part'] }, 'Main: Sub part');
assert.equal(sub.match, 'exact');
assert.equal(sub.title, 'Main: Sub part');

const mk = (doi, title, type = 'journal-article') => ({ DOI: doi, title: [title], type });
const fake = async () => ({ ok: true, status: 200, json: async () => ({ message: { items: [
  mk('10.1/review', 'Attention is all you need', 'peer-review'),
  mk('10.1/paper', 'Attention is all you need'),
  mk('10.1/PAPER', 'Attention is all you need'),
  mk('10.1/other', 'Something unrelated entirely')
] } }) });
const r = await findByTitle('Attention is all you need', fake);
assert.equal(r.status, 'ok');
assert.deepEqual(r.results.map((x) => x.doi), ['10.1/paper', '10.1/review', '10.1/other']); // dedupe + review demoted

assert.equal((await findByTitle('short', fake)).error, 'short');
assert.equal((await findByTitle('long enough title', async () => ({ status: 429, ok: false }))).error, 'rate');
assert.equal((await findByTitle('long enough title', async () => { throw new Error('x'); })).error, 'network');
console.log('all tests passed');
