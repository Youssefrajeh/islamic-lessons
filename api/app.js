// واجهة خلفية واحدة: كل طلب POST يحمل { action, ... } ورمز الجلسة في ترويسة Authorization
import { MongoClient } from 'mongodb';
import { attachDatabasePool } from '@vercel/functions';
import { randomBytes, randomInt, scrypt as _scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(_scrypt);
const IDLE = 5 * 60e3; // تنتهي الجلسة بعد 5 دقائق بلا نشاط
let ready;

function connect() {
  if (!ready) {
    const client = new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 5, maxIdleTimeMS: 5000, serverSelectionTimeoutMS: 8000 });
    try { attachDatabasePool(client); } catch {}
    ready = (async () => {
      await client.connect();
      const database = client.db(process.env.MONGODB_DB || 'islamic_lessons');
      // Launch with empty content. Keep the original pilot collections intact for rollback.
      const shared = new Set(['users', 'tokens', 'limits', 'meta']);
      const db = { collection: name => database.collection(shared.has(name) ? name : 'live_' + name) };
      await Promise.all([
        db.collection('staff').createIndex({ code: 1 }, { unique: true }),
        db.collection('users').createIndex({ code: 1 }, { unique: true }),
        db.collection('tokens').createIndex({ exp: 1 }, { expireAfterSeconds: 0 }),
        db.collection('tokens').createIndex({ uid: 1 }),
        db.collection('limits').createIndex({ exp: 1 }, { expireAfterSeconds: 0 }),
        db.collection('attendance').createIndex({ pid: 1 }),
        db.collection('answers').createIndex({ qid: 1 }),
      ]);
      return db;
    })();
    ready.catch(() => { ready = null; client.close().catch(() => {}); });
  }
  return ready;
}

class Fail extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const bad = (c = 'invalid') => { throw new Fail(400, c); };
const sha = s => createHash('sha256').update(s).digest('hex');
const newId = () => randomBytes(9).toString('hex');

// --- التحقق من المدخلات: لا يصل إلى قاعدة البيانات إلا نص أو رقم ---
const str = (v, max, required) => {
  if (v == null) v = '';
  if (typeof v !== 'string' || v.length > max) bad();
  v = v.trim();
  if (required && !v) bad();
  return v;
};
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : bad());
const docId = v => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : bad());
const codeOf = v => str(v, 60, true).normalize('NFKC').toLowerCase();
const password = v => (typeof v === 'string' && v.length >= 8 && v.length <= 200 ? v : bad('weak_password'));
const axis = v => int(v, -1, 17);
const CLEAN = {
  program: d => ({ title: str(d.title, 200), body: str(d.body, 16000) }),
  sessions: d => ({
    status: ['draft','published','completed'].includes(d.status) ? d.status : bad(),
    title: str(d.title, 200, true), date: /^(\d{4}-\d\d-\d\d)?$/.test(str(d.date, 10)) ? str(d.date, 10) : bad(), time: /^((?:[01]\d|2[0-3]):[0-5]\d)?$/.test(str(d.time, 5)) ? str(d.time, 5) : bad(), place: str(d.place, 200), speaker: str(d.speaker, 200), method: str(d.method, 200), notes: str(d.notes, 8000), axis: axis(d.axis), n: int(d.n ?? 99, 0, 9999) }),
  questions: d => ({ text: str(d.text, 2000, true), axis: axis(d.axis), answer: str(d.answer, 8000), by: str(d.by, 200), at: int(d.at ?? Date.now(), 0, 1e14) }),
  library: d => {
    const url = str(d.url, 1000);
    if (url) {
      if (!/^https:\/\//.test(url) || !URL.canParse(url)) bad();
      const link = new URL(url);
      if (link.username || link.password) bad();
    }
    return { title: str(d.title, 300, true), type: int(d.type, 0, 3), axis: axis(d.axis), url, body: str(d.body, 8000) };
  },
  quiz: d => { if (!Array.isArray(d.opts) || d.opts.length < 2 || d.opts.length > 4) bad(); const opts = d.opts.map(o => str(o, 500, true)); return { text: str(d.text, 1000, true), opts, correct: int(d.correct, 0, opts.length - 1), axis: axis(d.axis) }; },
};

// --- كلمات المرور ---
async function hash(p, salt = randomBytes(16).toString('hex')) { return salt + ':' + (await scrypt(p, salt, 64)).toString('hex'); }
const DUMMY = 'x:' + '0'.repeat(128);
async function matches(p, stored) {
  const [salt, h] = (stored || DUMMY).split(':');
  return timingSafeEqual(await scrypt(p, salt, 64), Buffer.from(h, 'hex')) && !!stored;
}
async function limit(db, key, max, ms) {
  const w = Math.floor(Date.now() / ms);
  const r = await db.collection('limits').findOneAndUpdate({ _id: sha(key) + w }, { $inc: { n: 1 }, $setOnInsert: { exp: new Date((w + 1) * ms) } }, { upsert: true, returnDocument: 'after' });
  if (r.n > max) throw new Fail(429, 'too_many');
}
async function issue(db, uid) {
  const token = randomBytes(32).toString('hex');
  await db.collection('tokens').insertOne({ _id: sha(token), uid, exp: new Date(Date.now() + IDLE) });
  return token;
}
const out = ({ _id, ...d }) => ({ id: _id, ...d });

// بلا حساب: المحتوى العام فقط. قائمة الأسماء والحضور والتقييمات والأسئلة غير المجابة للإدارة وحدها.
async function state(db, me) {
  const all = (c, q = {}, o) => db.collection(c).find(q, o).toArray();
  const [people, sessions, attendance, surveys, questions, library, quiz, open, program] = await Promise.all([
    me ? all('staff', { role: 'staff' }, { projection: { code: 1, cat: 1 } }) : [],
    all('sessions', me ? {} : { status: { $in: ['published','completed'] } }), me ? all('attendance') : [], me ? all('surveys') : [],
    all('questions', me ? {} : { answer: { $ne: '' } }), all('library'), all('quiz'), all('checkins', { exp: { $gt: new Date() } }), all('program'),
  ]);
  // نتائج الاختبار للإدارة فقط: عدد من اختار كل خيار في كل سؤال، بلا أي هوية
  const picks = me ? await db.collection('answers').aggregate([{ $group: { _id: { q: '$qid', p: '$pick' }, n: { $sum: 1 } } }]).toArray() : [];
  const results = {};
  for (const { _id, n } of picks) (results[_id.q] ||= [0, 0, 0, 0])[_id.p] = n;
  return {
    me: me && { id: me._id, name: me.code, must: !!me.must },
    people: people.map(p => ({ id: p._id, name: p.code, cat: p.cat })),
    sessions: sessions.map(out), attendance: attendance.map(a => ({ id: a._id, sid: a.sid, pid: a.pid })),
    surveys: surveys.map(s => ({ id: s._id, sid: s.sid, rating: s.rating, note: s.note })).sort((a, b) => (a.id < b.id ? -1 : 1)),
    program: program.map(out), questions: questions.map(out), library: library.map(out), quiz: quiz.map(out),
    open: open.map(c => ({ sid: c._id, exp: +c.exp, ...(me ? { code: c.code } : {}) })),
    ...(me ? { results: Object.entries(results).map(([qid, n]) => ({ qid, n })) } : {}),
  };
}

// أول دخول للإدارة: اسم المستخدم admin وكلمة المرور هي قيمة SETUP_KEY في Vercel، ثم يُطلب تغييرها.
// كل قيمة تعمل مرة واحدة. إن نُسيت كلمة المرور: ضع قيمة جديدة في SETUP_KEY وأعد النشر ثم ادخل بها.
async function firstAdmin(db, code, pass) {
  const key = process.env.SETUP_KEY || '', used = sha('setup:' + key), meta = db.collection('meta');
  if (code !== 'admin' || key.length < 16 || !timingSafeEqual(Buffer.from(sha(pass)), Buffer.from(sha(key)))) return null;
  const old = await db.collection('users').findOne({ role: 'admin' }), m = await meta.findOne({ _id: 'setup' });
  if (m ? !m.key || m.key === used : old) return null;
  if (m) { if (!(await meta.findOneAndUpdate({ _id: 'setup', key: m.key }, { $set: { key: used } }))) return null; }
  else { try { await meta.insertOne({ _id: 'setup', key: used }); } catch { return null; } }
  const next = { code, cat: 2, role: 'admin', must: true, pass: await hash(pass) };
  if (old) {
    await db.collection('users').updateOne({ _id: old._id }, { $set: next });
    await db.collection('tokens').deleteMany({ uid: old._id });
    return { _id: old._id, ...next };
  }
  const u = { _id: newId(), ...next };
  await db.collection('users').insertOne(u);
  return u;
}

const OPEN = {
  // --- متاح للجميع بلا حساب ---
  async ask(db, b, ip) {
    await limit(db, 'ask:' + ip, 40, 36e5);
    await db.collection('questions').insertOne({ _id: newId(), ...CLEAN.questions({ text: b.text, axis: b.axis }) }); // لا يُحفظ اسم السائل
  },
  async survey(db, b, ip) {
    const sid = docId(b.sid), dev = typeof b.dev === 'string' && /^[a-z0-9]{12,40}$/.test(b.dev) ? b.dev : bad();
    await limit(db, 'survey:' + ip, 200, 36e5);
    if (!await db.collection('sessions').findOne({ _id: sid, status: 'completed' })) bad('survey_closed');
    await db.collection('surveys').replaceOne({ _id: sid.slice(0, 15) + '_' + sha(sid + dev).slice(0, 24) }, { sid, rating: int(b.rating, 1, 5), note: str(b.note, 2000) }, { upsert: true });
  },
  // إجابة اختبار بلا اسم: سجل واحد لكل جهاز في كل سؤال، والإجابة الجديدة تحل محل القديمة
  async answer(db, b, ip) {
    const qid = docId(b.qid), dev = typeof b.dev === 'string' && /^[a-z0-9]{12,40}$/.test(b.dev) ? b.dev : bad();
    await limit(db, 'answer:' + ip, 600, 36e5);
    const q = await db.collection('quiz').findOne({ _id: qid });
    if (!q || (b.revision ?? '') !== (q.revision ?? '')) throw new Fail(409, 'quiz_changed');
    const pick = int(b.pick, 0, q.opts.length - 1);
    await db.collection('answers').replaceOne({ _id: qid.slice(0, 15) + '_' + sha(qid + dev).slice(0, 24) }, { qid, pick }, { upsert: true });
  },
  async checkin(db, b, ip) {
    const sid = docId(b.sid), name = codeOf(b.name), code = str(b.code, 10, true);
    await limit(db, 'checkip:' + ip, 300, 6e5);
    await limit(db, 'check:' + name, 8, 6e5);
    const c = await db.collection('checkins').findOne({ _id: sid, exp: { $gt: new Date() } });
    if (!c || !await db.collection('sessions').findOne({ _id: sid, status: 'published' })) throw new Fail(409, 'checkin_closed');
    if (c.code !== code) throw new Fail(403, 'wrong_code'); // قبل فحص الاسم، حتى لا تُكشف القائمة
    const p = await db.collection('staff').findOne({ code: name, role: 'staff' });
    if (!p) throw new Fail(404, 'not_listed');
    await mark(db, sid, p._id, true);
  },
  async login(db, b, ip) {
    const code = codeOf(b.code);
    if (typeof b.password !== 'string' || b.password.length > 200) bad();
    await limit(db, 'ip:' + ip, 100, 9e5);
    // الحد لكل جهاز وشبكة، حتى لا يستطيع غريب قفل حساب الإدارة
    await limit(db, 'login:' + ip + ':' + code, 10, 9e5);
    await limit(db, 'loginall:' + code, 500, 9e5);
    let u = await db.collection('users').findOne({ code, role: 'admin' });
    if (!(await matches(b.password, u?.pass))) u = await firstAdmin(db, code, b.password);
    if (!u) throw new Fail(401, 'wrong_login');
    // يسجّل القيمة الحالية كمستخدمة، حتى تعمل الاستعادة بقيمة جديدة فقط
    await db.collection('meta').updateOne({ _id: 'setup', key: { $exists: false } }, { $set: { key: sha('setup:' + (process.env.SETUP_KEY || '')) } });
    return { token: await issue(db, u._id) };
  },
};

const ACCOUNT = {
  async ping() {},
  async logout(db, me, b, token) { await db.collection('tokens').deleteOne({ _id: sha(token) }); },
  async password(db, me, b, token) {
    await limit(db, 'pw:' + me._id, 10, 9e5);
    if (!(await matches(String(b.old ?? ''), me.pass))) throw new Fail(403, 'wrong_password');
    if (b.password === b.old) bad('same_password');
    await db.collection('users').updateOne({ _id: me._id }, { $set: { pass: await hash(password(b.password)) }, $unset: { must: '' } });
    await db.collection('tokens').deleteMany({ uid: me._id, _id: { $ne: sha(token) } });
  },
};
async function mark(db, sid, pid, on) {
  const _id = sid + '_' + pid;
  if (on) await db.collection('attendance').updateOne({ _id }, { $setOnInsert: { sid, pid, at: new Date() } }, { upsert: true });
  else await db.collection('attendance').deleteOne({ _id });
}
const ADMIN = {
  async save(db, me, b) {
    if (!Object.hasOwn(CLEAN, b.col)) bad();
    if (!b.data || typeof b.data !== 'object') bad();
    const _id = docId(b.id), data = CLEAN[b.col](b.data);
    if (b.col === 'program' && (_id === 'plan' ? !data.body : !/^topic(\d|1[0-7])$/.test(_id) || !data.title)) bad();
    if (b.col === 'library' && !data.url && !data.body) bad();
    if (b.col === 'sessions' && data.date) {
      const date = new Date(data.date);
      if (!Number.isFinite(+date) || date.toISOString().slice(0,10) !== data.date) bad();
    }
    if (b.col === 'quiz') { // تغيّرت الخيارات أو الإجابة الصحيحة: النتائج القديمة لم تعد صالحة
      const old = await db.collection('quiz').findOne({ _id });
      const changed = old && (old.text !== data.text || JSON.stringify(old.opts) !== JSON.stringify(data.opts) || old.correct !== data.correct);
      data.revision = changed || !old ? newId() : (old.revision ?? '');
      if (changed) await db.collection('answers').deleteMany({ qid: _id });
    }
    await db.collection(b.col).replaceOne({ _id }, data, { upsert: true });
    if (b.col === 'sessions' && data.status !== 'published') await db.collection('checkins').deleteOne({ _id });
  },
  async del(db, me, b) {
    if (!Object.hasOwn(CLEAN, b.col) && b.col !== 'surveys') bad();
    await db.collection(b.col).deleteOne({ _id: docId(b.id) });
    if (b.col === 'sessions') await Promise.all([
      db.collection('checkins').deleteOne({ _id: b.id }),
      db.collection('attendance').deleteMany({ sid: b.id }),
      db.collection('surveys').deleteMany({ sid: b.id }),
    ]);
    if (b.col === 'quiz') await db.collection('answers').deleteMany({ qid: b.id });
  },
  async att(db, me, b) {
    const pid = docId(b.pid);
    if (b.on && !await db.collection('sessions').findOne({ _id: docId(b.sid), status: { $ne: 'draft' } })) bad();
    if (b.on && !(await db.collection('staff').findOne({ _id: pid, role: 'staff' }))) bad();
    await mark(db, docId(b.sid), pid, b.on === true);
  },
  async open(db, me, b) {
    const _id = docId(b.sid);
    if (b.on && !await db.collection('sessions').findOne({ _id, status: 'published' })) bad();
    if (b.on) await db.collection('checkins').replaceOne({ _id }, { code: String(randomInt(1e5, 1e6)), exp: new Date(Date.now() + 72e5) }, { upsert: true });
    else await db.collection('checkins').deleteOne({ _id });
  },
  async addPeople(db, me, b) {
    if (!Array.isArray(b.codes) || !b.codes.length || b.codes.length > 300) bad('too_many_codes');
    const cat = int(b.cat, 0, 4), codes = [...new Set(b.codes.map(codeOf))];
    let added = 0;
    for (const code of codes) {
      try { await db.collection('staff').insertOne({ _id: newId(), code, cat, role: 'staff' }); added++; }
      catch (e) { if (e.code !== 11000) throw e; }
    }
    return { added, skipped: codes.length - added };
  },
  async editPerson(db, me, b) {
    try { await db.collection('staff').updateOne({ _id: docId(b.id), role: 'staff' }, { $set: { code: codeOf(b.code), cat: int(b.cat, 0, 4) } }); }
    catch (e) { if (e.code === 11000) throw new Fail(409, 'code_taken'); throw e; }
  },
  async delPerson(db, me, b) {
    const _id = docId(b.id);
    await db.collection('staff').deleteOne({ _id, role: 'staff' });
    await db.collection('attendance').deleteMany({ pid: _id });
  },
};

// سبب تعذّر الاتصال، بلا أي تفاصيل سرية
function dbReason(e) {
  const n = e?.name || '', m = String(e?.message || '');
  if (e?.code === 8000 || e?.code === 18 || /bad auth|authentication failed/i.test(m)) return 'db_auth';
  if (n === 'MongoParseError' || n === 'MongoInvalidArgumentError' || n === 'MongoAPIError' || e?.syscall === 'querySrv' || /ENOTFOUND|URI malformed/i.test(m)) return 'db_uri';
  if (n === 'MongoServerSelectionError' || n.startsWith('MongoNetwork')) return 'db_network';
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const send = (s, o) => res.status(s).json(o);
  try {
    if (req.method !== 'POST') return send(405, { error: 'method' });
    if (!process.env.MONGODB_URI) return send(503, { error: 'not_configured' });
    const b = req.body;
    if (!b || typeof b !== 'object' || typeof b.action !== 'string') bad();
    const db = await connect(), ip = String(req.headers['x-real-ip'] || 'local');
    if (Object.hasOwn(OPEN, b.action)) return send(200, (await OPEN[b.action](db, b, ip)) || { ok: true });
    const token = (/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '') || [])[1];
    const t = token && await db.collection('tokens').findOne({ _id: sha(token), exp: { $gt: new Date(), $lte: new Date(Date.now() + IDLE + 5000) } });
    const me = t && await db.collection('users').findOne({ _id: t.uid, role: 'admin' });
    if (b.action === 'state' && !me) return send(200, await state(db, null));
    if (!me) return send(401, { error: 'signed_out' });
    // التحديث التلقائي لا يمدد الجلسة، بل نشاط المستخدم فقط
    if (b.active === true) await db.collection('tokens').updateOne({ _id: sha(token) }, { $set: { exp: new Date(Date.now() + IDLE) } });
    if (me.must && !['state', 'ping', 'password', 'logout'].includes(b.action)) throw new Fail(403, 'must_change');
    if (b.action === 'state' && me.must) return send(200, { me: { id: me._id, name: me.code, must: true } });
    if (b.action === 'state') return send(200, await state(db, me));
    const fn = Object.hasOwn(ACCOUNT, b.action) ? ACCOUNT[b.action] : Object.hasOwn(ADMIN, b.action) ? ADMIN[b.action] : null;
    if (!fn) throw new Fail(403, 'forbidden');
    return send(200, (await fn(db, me, b, token)) || { ok: true });
  } catch (e) {
    if (e instanceof Fail) return send(e.status, { error: e.code });
    const why = dbReason(e);
    if (why) { console.error(why, e?.name, e?.code); return send(503, { error: 'server' }); }
    console.error(e?.name, e?.code); // بلا رسالة الخطأ كاملة حتى لا يتسرب عنوان القاعدة
    return send(500, { error: 'server' });
  }
}
