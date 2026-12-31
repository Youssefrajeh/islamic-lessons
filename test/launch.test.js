import test from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';
import handler from '../api/app.js';

test('pilot isolation, session visibility, feedback and cleanup', async t => {
  // In-memory collections only. No live credentials or network access.
  const rows = { sessions: [{ _id: 'pilot' }], users: [{ _id: 'owner', role: 'admin' }] };
  const collection = name => {
    const data = rows[name] ??= [];
    const match = q => row => Object.entries(q).every(([key, value]) =>
      value?.$in ? value.$in.includes(row[key]) : row[key] === value);
    return {
      createIndex() {},
      find: q => ({ toArray: () => data.filter(match(q)) }),
      findOne: q => name === 'tokens' ? { uid: 'owner' } : data.find(match(q)),
      findOneAndUpdate: () => ({ n: 1 }),
      aggregate: () => ({ toArray: () => [] }),
      replaceOne(q, fields) {
        const existing = data.find(match(q));
        if (existing) Object.assign(existing, fields);
        else data.push({ ...q, ...fields });
      },
      deleteMany(q) { rows[name] = data.filter(r => !match(q)(r)); },
      deleteOne(q) { this.deleteMany(q); },
    };
  };
  t.mock.method(MongoClient.prototype, 'connect', async () => {});
  t.mock.method(MongoClient.prototype, 'db', () => ({ collection }));
  const previous = process.env.MONGODB_URI;
  process.env.MONGODB_URI = 'mongodb://localhost';
  t.after(() => {
    if (previous === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = previous;
  });
  async function request(body, admin = false, expected = 200) {
    let status, result;
    const headers = admin ? { authorization: 'Bearer ' + 'a'.repeat(64) } : {};
    await handler({ method: 'POST', headers, body }, {
      setHeader() {}, status(n) { status = n; return this; }, json(data) { result = data; },
    });
    assert.equal(status, expected, JSON.stringify(result));
    return result;
  }
  const save = status => request({ action: 'save', col: 'sessions', id: 'lesson',
    data: { title: 'لقاء', axis: -1, status } }, true);
  const state = () => request({ action: 'state' });
  const survey = { action: 'survey', sid: 'lesson', dev: '123456789abc', rating: 4 };
  assert.deepEqual((await state()).sessions, []);
  await save('draft');
  assert.deepEqual((await state()).sessions, []);
  rows.users[0].must = true;
  const restricted = await request({ action: 'state' }, true);
  assert.equal(restricted.me.must, true);
  assert.deepEqual(Object.keys(restricted), ['me']);
  rows.users[0].must = false;
  assert.equal((await request({ action: 'state' }, true)).sessions.length, 1);
  const material = url => ({ action: 'save', col: 'library', id: 'reading',
    data: { title: 'قراءة', type: 0, axis: 2, url } });
  await request(material('https://'), true, 400);
  await request(material('https://user@example.org/'), true, 400);
  await request(material('https://example.org/'), true);
  assert.equal((await state()).library[0].axis, 2);
  const topic = (id, data) => ({ action: 'save', col: 'program', id, data });
  await request(topic('topic17', { title: 'محور', body: '' }), true);
  await request(topic('topic18', { title: 'محور', body: '' }), true, 400);
  await request(topic('plan', { body: '' }), true, 400);
  const lesson = axis => ({ action: 'save', col: 'sessions', id: 'lesson',
    data: { title: 'لقاء', axis, status: 'draft' } });
  await request(lesson(17), true);
  await request(lesson(18), true, 400);
  await save('published');
  assert.equal((await state()).sessions[0].id, 'lesson');
  await request(survey, false, 400);
  await save('completed');
  await request(survey);
  assert.equal(rows.live_surveys.length, 1);
  await request({ action: 'del', col: 'sessions', id: 'lesson' }, true);
  assert.deepEqual((await state()).sessions, []);
  assert.deepEqual(rows.live_surveys, []);
  assert.deepEqual(rows.sessions, [{ _id: 'pilot' }]);
});
