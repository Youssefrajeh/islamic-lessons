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
      const db = client.db(process.env.MONGODB_DB || 'islamic_lessons');
      await Promise.all([
        db.collection('users').createIndex({ code: 1 }, { unique: true }),
        db.collection('tokens').createIndex({ exp: 1 }, { expireAfterSeconds: 0 }),
        db.collection('tokens').createIndex({ uid: 1 }),
        db.collection('limits').createIndex({ exp: 1 }, { expireAfterSeconds: 0 }),
        db.collection('attendance').createIndex({ pid: 1 }),
        db.collection('surveys').createIndex({ uid: 1 }),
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
const axis = v => int(v, -1, 5);
const CLEAN = {
  sessions: d => ({ title: str(d.title, 200, true), date: /^(\d{4}-\d\d-\d\d)?$/.test(str(d.date, 10)) ? str(d.date, 10) : bad(), time: /^(\d\d:\d\d)?$/.test(str(d.time, 5)) ? str(d.time, 5) : bad(), place: str(d.place, 200), speaker: str(d.speaker, 200), method: str(d.method, 200), notes: str(d.notes, 8000), axis: axis(d.axis), n: int(d.n ?? 99, 0, 9999) }),
  questions: d => ({ text: str(d.text, 2000, true), axis: axis(d.axis), answer: str(d.answer, 8000), by: str(d.by, 200), at: int(d.at ?? Date.now(), 0, 1e14) }),
  library: d => { const url = str(d.url, 1000); if (url && !/^https:\/\//.test(url)) bad(); return { title: str(d.title, 300, true), type: int(d.type, 0, 3), url, body: str(d.body, 8000), axis: axis(d.axis) }; },
  quiz: d => { if (!Array.isArray(d.opts) || d.opts.length < 2 || d.opts.length > 4) bad(); const opts = d.opts.map(o => str(o, 500, true)); return { text: str(d.text, 1000, true), opts, correct: int(d.correct, 0, opts.length - 1), axis: axis(d.axis) }; },
};

// --- كلمات المرور ---
async function hash(p, salt = randomBytes(16).toString('hex')) { return salt + ':' + (await scrypt(p, salt, 64)).toString('hex'); }
const DUMMY = 'x:' + '0'.repeat(128);
async function matches(p, stored) {
  const [salt, h] = (stored || DUMMY).split(':');
  return timingSafeEqual(await scrypt(p, salt, 64), Buffer.from(h, 'hex')) && !!stored;
}
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const tempPass = () => Array.from({ length: 10 }, () => ABC[randomInt(ABC.length)]).join('');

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

async function state(db, me) {
  const admin = me.role === 'admin';
  const all = (c, q = {}, o) => db.collection(c).find(q, o).toArray();
  const [people, sessions, attendance, surveys, questions, library, quiz, open] = await Promise.all([
    admin ? all('users', {}, { projection: { code: 1, cat: 1, role: 1, must: 1 } }) : [me],
    all('sessions'), all('attendance', admin ? {} : { pid: me._id }), all('surveys', admin ? {} : { uid: me._id }),
    all('questions'), all('library'), all('quiz'), all('checkins', { exp: { $gt: new Date() } }),
  ]);
  return {
    me: { id: me._id, name: me.code, role: me.role, must: !!me.must },
    people: people.map(p => ({ id: p._id, name: p.code, cat: p.cat, role: p.role, must: !!p.must })),
    sessions: sessions.map(out), attendance: attendance.map(a => ({ id: a._id, sid: a.sid, pid: a.pid })),
    // التقييمات تصل إلى المنظم بلا هوية صاحبها، وبترتيب لا يدل عليه
    surveys: surveys.map(s => ({ id: sha(s._id + process.env.SETUP_KEY).slice(0, 16), sid: s.sid, rating: s.rating, note: s.note })).sort((a, b) => (a.id < b.id ? -1 : 1)),
    questions: questions.map(out), library: library.map(out), quiz: quiz.map(out),
    open: open.map(c => ({ sid: c._id, exp: +c.exp, ...(admin ? { code: c.code } : {}) })),
  };
}

// أول دخول للإدارة: اسم المستخدم admin وكلمة المرور هي قيمة SETUP_KEY في Vercel، ثم يُطلب تغييرها.
// يعمل مرة واحدة فقط، ما دام لا يوجد أي منظم.
async function firstAdmin(db, code, pass) {
  const key = process.env.SETUP_KEY || '';
  if (code !== 'admin' || key.length < 16 || !timingSafeEqual(Buffer.from(sha(pass)), Buffer.from(sha(key)))) return null;
  if (await db.collection('users').findOne({ role: 'admin' })) return null;
  try { await db.collection('meta').insertOne({ _id: 'setup', at: new Date() }); } catch { return null; }
  const u = { _id: newId(), code, cat: 2, role: 'admin', must: true, pass: await hash(pass) };
  try { await db.collection('users').insertOne(u); } catch (e) { await db.collection('meta').deleteOne({ _id: 'setup' }); throw e; }
  return u;
}

const OPEN = {
  async login(db, b, ip) {
    const code = codeOf(b.code);
    if (typeof b.password !== 'string' || b.password.length > 200) bad();
    await limit(db, 'ip:' + ip, 300, 9e5);
    await limit(db, 'login:' + code, 10, 9e5);
    const u = (await db.collection('users').findOne({ code })) || (await firstAdmin(db, code, b.password));
    if (!(await matches(b.password, u?.pass))) throw new Fail(401, 'wrong_login');
    return { token: await issue(db, u._id) };
  },
};

const STAFF = {
  state,
  async ping() {},
  async logout(db, me, b, token) { await db.collection('tokens').deleteOne({ _id: sha(token) }); },
  async password(db, me, b, token) {
    await limit(db, 'pw:' + me._id, 10, 9e5);
    if (!(await matches(String(b.old ?? ''), me.pass))) throw new Fail(403, 'wrong_password');
    if (b.password === b.old) bad('same_password');
    await db.collection('users').updateOne({ _id: me._id }, { $set: { pass: await hash(password(b.password)) }, $unset: { must: '' } });
    await db.collection('tokens').deleteMany({ uid: me._id, _id: { $ne: sha(token) } });
  },
  async ask(db, me, b) {
    await limit(db, 'ask:' + me._id, 20, 36e5);
    await db.collection('questions').insertOne({ _id: newId(), ...CLEAN.questions({ text: b.text, axis: b.axis }) }); // لا يُحفظ اسم السائل
  },
  async survey(db, me, b) {
    const sid = docId(b.sid);
    await db.collection('surveys').replaceOne({ _id: sid + '_' + me._id }, { sid, uid: me._id, rating: int(b.rating, 1, 5), note: str(b.note, 2000) }, { upsert: true });
  },
  async checkin(db, me, b) {
    const sid = docId(b.sid), code = str(b.code, 10, true);
    await limit(db, 'check:' + me._id, 8, 6e5);
    const c = await db.collection('checkins').findOne({ _id: sid, exp: { $gt: new Date() } });
    if (!c) throw new Fail(409, 'checkin_closed');
    if (c.code !== code) throw new Fail(403, 'wrong_code');
    await mark(db, sid, me._id, true);
  },
};
async function mark(db, sid, pid, on) {
  const _id = sid + '_' + pid;
  if (on) await db.collection('attendance').updateOne({ _id }, { $setOnInsert: { sid, pid, at: new Date() } }, { upsert: true });
  else await db.collection('attendance').deleteOne({ _id });
}
const notLastAdmin = async (db, id) => { if (!(await db.collection('users').findOne({ role: 'admin', _id: { $ne: id } }))) throw new Fail(409, 'last_admin'); };

const ADMIN = {
  async save(db, me, b) {
    if (!Object.hasOwn(CLEAN, b.col)) bad();
    if (!b.data || typeof b.data !== 'object') bad();
    await db.collection(b.col).replaceOne({ _id: docId(b.id) }, CLEAN[b.col](b.data), { upsert: true });
  },
  async del(db, me, b) {
    if (!Object.hasOwn(CLEAN, b.col)) bad();
    await db.collection(b.col).deleteOne({ _id: docId(b.id) });
  },
  async att(db, me, b) {
    const pid = docId(b.pid);
    if (b.on && !(await db.collection('users').findOne({ _id: pid }))) bad();
    await mark(db, docId(b.sid), pid, b.on === true);
  },
  async open(db, me, b) {
    const _id = docId(b.sid);
    if (b.on) await db.collection('checkins').replaceOne({ _id }, { code: String(randomInt(1e5, 1e6)), exp: new Date(Date.now() + 72e5) }, { upsert: true });
    else await db.collection('checkins').deleteOne({ _id });
  },
  async addPeople(db, me, b) {
    if (!Array.isArray(b.codes) || !b.codes.length || b.codes.length > 50) bad('too_many_codes');
    const cat = int(b.cat, 0, 4), codes = [...new Set(b.codes.map(codeOf))], added = [], skipped = [];
    for (const code of codes) {
      const pin = tempPass();
      try { await db.collection('users').insertOne({ _id: newId(), code, cat, role: 'staff', must: true, pass: await hash(pin) }); added.push({ code, pin }); }
      catch (e) { if (e.code !== 11000) throw e; skipped.push(code); }
    }
    return { added, skipped };
  },
  async editPerson(db, me, b) {
    const _id = docId(b.id), role = b.role === 'admin' ? 'admin' : 'staff';
    if (role === 'staff') await notLastAdmin(db, _id);
    try { await db.collection('users').updateOne({ _id }, { $set: { code: codeOf(b.code), cat: int(b.cat, 0, 4), role } }); }
    catch (e) { if (e.code === 11000) throw new Fail(409, 'code_taken'); throw e; }
  },
  async resetPerson(db, me, b) {
    const _id = docId(b.id), pin = tempPass();
    if (_id === me._id) bad('self');
    const u = await db.collection('users').findOneAndUpdate({ _id }, { $set: { pass: await hash(pin), must: true } });
    if (!u) bad();
    await db.collection('tokens').deleteMany({ uid: _id });
    return { added: [{ code: u.code, pin }], skipped: [] };
  },
  async delPerson(db, me, b) {
    const _id = docId(b.id);
    if (_id === me._id) bad('self');
    await notLastAdmin(db, _id);
    await db.collection('users').deleteOne({ _id });
    await Promise.all([db.collection('tokens').deleteMany({ uid: _id }), db.collection('attendance').deleteMany({ pid: _id }), db.collection('surveys').deleteMany({ uid: _id })]);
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
    if (Object.hasOwn(OPEN, b.action)) return send(200, await OPEN[b.action](db, b, ip));
    const token = (/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '') || [])[1];
    const t = token && await db.collection('tokens').findOne({ _id: sha(token), exp: { $gt: new Date(), $lte: new Date(Date.now() + IDLE + 5000) } });
    const me = t && await db.collection('users').findOne({ _id: t.uid });
    if (!me) return send(401, { error: 'signed_out' });
    // التحديث التلقائي لا يمدد الجلسة، بل نشاط المستخدم فقط
    if (b.active === true) await db.collection('tokens').updateOne({ _id: sha(token) }, { $set: { exp: new Date(Date.now() + IDLE) } });
    if (me.must && !['state', 'ping', 'password', 'logout'].includes(b.action)) throw new Fail(403, 'must_change');
    const fn = Object.hasOwn(STAFF, b.action) ? STAFF[b.action] : me.role === 'admin' && Object.hasOwn(ADMIN, b.action) ? ADMIN[b.action] : null;
    if (!fn) throw new Fail(403, 'forbidden');
    return send(200, (await fn(db, me, b, token)) || { ok: true });
  } catch (e) {
    if (e instanceof Fail) return send(e.status, { error: e.code });
    const why = dbReason(e);
    if (why) { console.error(why, e?.name, e?.code); return send(503, { error: why }); }
    console.error(e?.name, e?.code); // بلا رسالة الخطأ كاملة حتى لا يتسرب عنوان القاعدة
    return send(500, { error: 'server' });
  }
}
