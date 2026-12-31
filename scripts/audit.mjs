import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { MongoClient, BSON } from 'mongodb';
import handler from '../api/app.js';

// Optional tools installed separately from the production dependencies.
assert.ok(process.env.AUDIT_TOOLS && process.env.AUDIT_BROWSER, 'Set AUDIT_TOOLS and AUDIT_BROWSER as described in README.md');
const requireTool = createRequire(process.env.AUDIT_TOOLS + '/package.json');
const { chromium } = requireTool('playwright-core');
const { MongoMemoryServer } = requireTool('mongodb-memory-server-core');
const headers = JSON.parse(readFileSync('vercel.json')).headers[0].headers;
const database = await MongoMemoryServer.create({instance:{ip:'127.0.0.1'}});
process.env.MONGODB_URI = database.getUri();
process.env.MONGODB_DB = 'local_website_audit';
process.env.SETUP_KEY = randomBytes(18).toString('hex');
const password = randomBytes(18).toString('hex');
let browser, server, client, admin, mobile, second, origin;
const errors = [];
const clicked = new Set();
const types = {css:'text/css',svg:'image/svg+xml',html:'text/html; charset=utf-8',js:'application/javascript',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};

async function serve(req,res){
  for(const {key,value} of headers)res.setHeader(key,value);
  if(req.url==='/api/app'){
    let raw='';
    for await (const part of req) raw+=part;
    req.body=JSON.parse(raw);
    res.status=n=>{res.statusCode=n;return res};
    res.json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))};
    return handler(req,res);
  }
  const name=req.url.slice(1)||'index.html';
  if(!/^(index\.html|emerald\.css|sky\.svg|website\.js|site\.webmanifest|icons\/[a-z0-9-]+\.png|icon\.png|logo\.png|fonts\/plex-arabic-[457]00\.woff2)$/.test(name)){
    res.writeHead(404);res.end();return;
  }
  res.setHeader('Content-Type',types[name.split('.').pop()]);
  res.end(readFileSync(name));
}
async function device(width,height){
  const p=await browser.newPage({viewport:{width,height},permissions:['clipboard-read','clipboard-write']});
  p.setDefaultTimeout(4000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.accept());
  await p.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  return p;
}
async function idle(p){
  await p.locator('#view[aria-busy="false"]').waitFor({state:'attached'});
}
async function go(p,hash){
  const url=origin+'/#'+hash;
  if(p.url()===url)await p.reload();
  else await p.goto(url);
  await idle(p);
  await p.locator('#view > *').first().waitFor({state:'visible'});
  assert.equal(await p.locator('#note').textContent(),'');
}
async function action(p,act,attr=''){
  await p.locator('[data-act="'+act+'"]'+attr+':visible').first().click();
  clicked.add(act);
  await idle(p);
}
async function submit(p,values={}){
  await p.locator('#dlg[open]').waitFor();
  for(const [key,value] of Object.entries(values)){
    const field=p.locator('#f-'+key);
    if(await field.evaluate(el=>el.tagName)==='SELECT')await field.selectOption(value);
    else await field.fill(value);
  }
  await p.click('#frm .pri');
  await idle(p);
  assert.equal(await p.locator('#ferr').textContent(),'');
  await p.locator('#dlg').waitFor({state:'hidden'});
}
async function form(p,act,values,attr=''){
  await action(p,act,attr);await submit(p,values);
}
async function login(key){
  await go(admin,'admin');
  await admin.fill('#g-code','admin');
  await admin.fill('#g-password',key);
  await action(admin,'eye');await action(admin,'eye');
  await admin.click('#gate .pri');
  await idle(admin);
  await admin.locator('#who:not([hidden])').waitFor();
}
// Exercise a data-only snapshot and restore using disposable test databases.
async function restoreCheck(db){
  const restored=client.db('local_website_restore');
  const collections=(await db.listCollections().toArray()).filter(c=>c.name.startsWith('live_'));
  assert.ok(collections.length>=8);
  for(const {name} of collections){
    const docs=await db.collection(name).find().sort({_id:1}).toArray();
    const snapshot=BSON.serialize({docs});
    if(docs.length)await restored.collection(name).insertMany(BSON.deserialize(snapshot).docs);
    assert.deepEqual(await restored.collection(name).find().sort({_id:1}).toArray(),docs);
  }
  console.log('PASS local content restore:',collections.length,'collections');
}
async function main(){
  server=createServer(serve);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  client=await MongoClient.connect(process.env.MONGODB_URI);
  const db=client.db(process.env.MONGODB_DB);
  const rows=name=>db.collection('live_'+name);
  browser=await chromium.launch({executablePath:process.env.AUDIT_BROWSER,headless:true});
  admin=await device(1366,860); mobile=await device(360,780); second=await device(768,1024);
  await second.route('**/api/app',route=>route.fulfill({status:503,json:{error:'server'}}),{times:1});
  await second.goto(origin+'/#sessions');
  await action(second,'retry');
  assert.equal(await second.locator('#note').textContent(),'');
  assert.ok(await second.isVisible('#hero'));
  await go(mobile,'sessions');
  assert.equal(await mobile.locator('#schedule option').count(),12);
  await mobile.emulateMedia({colorScheme:'light'});
  await mobile.reload();await idle(mobile);
  await mobile.click('#theme');
  assert.equal(await mobile.locator('html').getAttribute('data-theme'),'dark');
  assert.equal(await mobile.locator('.quick a').count(),4);
  assert.ok(await mobile.isVisible('.card-guide img'));
  assert.ok(await mobile.isHidden('.brand img'));
  assert.ok(await mobile.isVisible('.swipe-hint'));
  const card=await mobile.locator('.scene').boundingBox();
  const dropdown=await mobile.locator('#schedule').boundingBox();
  assert.ok(dropdown.y>=card.y+card.height && dropdown.y<(await mobile.locator('.quick').boundingBox()).y);
  const start=await mobile.inputValue('#schedule');
  await mobile.mouse.move(card.x+60,card.y+80);
  await mobile.mouse.down();
  await mobile.mouse.move(card.x+180,card.y+80,{steps:5});
  await mobile.mouse.up();
  assert.notEqual(await mobile.inputValue('#schedule'),start);
  assert.deepEqual(await mobile.locator('.scene').boundingBox(),card);
  assert.deepEqual(await mobile.locator('#schedule').boundingBox(),dropdown);
  await mobile.selectOption('#schedule',start);
  await mobile.click('#details');
  assert.ok(await mobile.locator('#view:focus').count());
  await login(process.env.SETUP_KEY);
  await submit(admin,{old:process.env.SETUP_KEY,password});
  await action(admin,'logout');
  await login(password);
  await action(admin,'password');
  await admin.click('#cancel');
  await admin.locator('#dlg').waitFor({state:'hidden'});
  console.log('PASS setup, required change, logout and new login');
  await form(admin,'person',{name:'staff1\nstaff2\nstaff1',cat:'1'});
  assert.equal(await rows('staff').countDocuments(),2);
  await go(admin,'people');
  await form(admin,'person',{name:'staff3'},'[data-id]:not([data-id=""])');
  await admin.fill('#find','staff3');
  assert.equal(await admin.locator('.list li').count(),1);
  await go(admin,'sessions');
  await form(admin,'addsess',{title:'لقاء أول',date:'2099-01-21',time:'11:15',method:'محاضرة',axis:'6'});
  await go(mobile,'sessions');
  assert.equal(await mobile.locator('#schedule option').count(),12,'a draft must not appear, and its topic door stays');
  await form(admin,'edit',{status:'published'});
  assert.ok((await admin.getByText('واتساب',{exact:true}).getAttribute('href')).startsWith('https://wa.me/?text='));
  await action(admin,'invite');
  const invite=await admin.evaluate(()=>navigator.clipboard.readText());
  assert.ok(invite.includes('#sessions/'));
  await form(admin,'addsess',{title:'لقاء ثان',status:'published'});
  await action(admin,'weekly');
  assert.ok(await rows('sessions').findOne({date:'2099-01-28'}));
  await action(admin,'go','[data-id="-1"]');
  await admin.selectOption('#schedule',{index:0});
  assert.equal(await admin.locator('.scene h1').innerText(),'لقاء أول');
  await action(admin,'opencheck');
  const pin=(await rows('checkins').findOne()).code;
  const sid=(await rows('checkins').findOne())._id;
  await Promise.all([mobile,second].map(p=>go(p,'sessions/'+sid)));
  assert.equal(await mobile.locator('#view [data-act=survey]').count(),0);
  await action(mobile,'checkin');
  await mobile.fill('#f-name','staff3');
  await mobile.fill('#f-code','123');
  await mobile.click('#frm .pri');
  assert.match(await mobile.locator('#ferr').innerText(),/ستة/);
  await mobile.click('#cancel');
  await mobile.locator('#dlg').waitFor({state:'hidden'});
  assert.equal(await rows('attendance').countDocuments(),0);
  await Promise.all([mobile,second].map(p=>form(p,'checkin',{name:'staff3',code:pin})));
  assert.equal(await rows('attendance').countDocuments(),1);
  await go(admin,'sessions/'+sid);
  assert.equal(await admin.locator('[data-att]:checked').count(),1);
  await admin.locator('[data-att]:not(:checked)').first().check();await idle(admin);
  assert.equal(await rows('attendance').countDocuments(),2);
  await action(admin,'closecheck');
  await action(admin,'opencheck');
  await form(admin,'edit',{status:'completed'});
  assert.equal(await rows('checkins').countDocuments(),0);
  await go(mobile,'sessions/'+sid);
  await form(mobile,'survey',{rating:'4',note:'جيد'});
  await form(mobile,'survey',{rating:'5'});
  assert.equal(await rows('surveys').countDocuments(),1);
  assert.equal((await rows('surveys').findOne()).rating,5);
  await go(admin,'people');await action(admin,'report');
  assert.ok((await admin.evaluate(()=>navigator.clipboard.readText())).includes('staff3'));
  console.log('PASS people, search, drafts, scheduling, links, simultaneous check-in, attendance, feedback and reporting');
  await go(mobile,'questions');
  await action(mobile,'ask');
  await mobile.fill('#f-text','سؤال محفوظ');
  await mobile.context().setOffline(true);
  await mobile.click('#frm .pri');
  await mobile.locator('#ferr:not(:empty)').waitFor();
  assert.equal(await mobile.inputValue('#f-text'),'سؤال محفوظ');
  await mobile.context().setOffline(false);
  await mobile.locator('#connection').waitFor({state:'hidden'});
  await mobile.click('#cancel');
  assert.equal(await rows('questions').countDocuments(),0);
  await form(mobile,'ask',{text:'سؤال قبل النشر'});
  await go(second,'questions');
  assert.equal(await second.locator('.list li').count(),0);
  await go(admin,'questions');
  await form(admin,'answer',{answer:'الإجابة',by:'المحاضر'});
  await go(second,'questions');
  assert.match(await second.locator('.list').innerText(),/الإجابة/);
  await go(admin,'library');
  await form(admin,'lib',{title:'مادة',body:'محتوى',url:'https://example.org/',axis:'8'});
  await go(mobile,'library');await action(mobile,'share');
  assert.match(await mobile.evaluate(()=>navigator.clipboard.readText()),/محتوى/);
  await mobile.fill('#filter','غير موجود');assert.ok(await mobile.isVisible('#noResults'));
  await go(admin,'plan');
  await form(admin,'topic',{title:'محور مخصص'});
  await form(admin,'program',{body:'خطة مخصصة'});
  await go(mobile,'plan');
  assert.match(await mobile.locator('#view').innerText(),/خطة مخصصة/);
  assert.equal(await mobile.locator('#view h3',{hasText:'أحكام التداوي والمداواة'}).count(),1);
  await go(mobile,'sessions');
  assert.equal(await mobile.getByText('محاور الدروس').count(),0);
  await go(mobile,'privacy');
  assert.equal(await mobile.locator('.policy section').count(),3);
  console.log('PASS question moderation, library sharing, search, editing topics, plan and privacy');
  await go(admin,'quiz');
  await form(admin,'quiz',{text:'اختبار',o0:'أ',o1:'ب',correct:'1'});
  await go(mobile,'quiz');
  await go(second,'quiz');
  await action(mobile,'pick','[data-i="0"]');
  await action(mobile,'reset');
  await action(mobile,'pick','[data-i="1"]');
  assert.equal(await rows('answers').countDocuments(),1);
  assert.equal((await rows('answers').findOne()).pick,1);
  await restoreCheck(db);
  await go(admin,'quiz');
  assert.equal(await admin.locator('.kpi b').last().innerText(),'100%');
  await form(admin,'quiz',{correct:'0'},'[data-id]:not([data-id=""])');
  assert.equal(await rows('answers').countDocuments(),0);
  await action(second,'pick','[data-i="0"]');
  assert.equal(await rows('answers').countDocuments(),0,'stale quiz submissions are rejected');
  assert.equal(await second.locator('.opt:enabled').count(),2);
  await go(mobile,'quiz');
  assert.equal(await mobile.locator('.opt:enabled').count(),2,'edited quiz must be answerable again');
  console.log('PASS quiz submission, retake, editing and result reset');
  for(const route of ['quiz','questions','library']){
    await go(admin,route);await action(admin,'del');
    assert.equal(await rows(route).countDocuments(),0);
  }
  await go(admin,'sessions/'+sid);
  await action(admin,'del','[data-id^="surveys/"]');
  assert.equal(await rows('surveys').countDocuments(),0);
  await action(admin,'del','[data-id^="sessions/"]');
  assert.equal(await rows('surveys').countDocuments(),0);
  assert.equal(await rows('attendance').countDocuments(),0);
  await go(admin,'people');await form(admin,'delperson',{});
  assert.equal(await rows('staff').countDocuments(),1);
  const saved=await rows('sessions').countDocuments();
  await Promise.all([admin,mobile].map(p=>go(p,'sessions/topic-lesson-8')));
  for(const p of [admin,mobile])assert.equal(await p.locator('#schedule option').count(),saved+12);
  assert.equal(await mobile.locator('#view [data-act=edit]').count(),0);
  assert.match(await mobile.locator('#view').innerText(),/ستُعلَن تفاصيل/);
  await form(admin,'edit',{speaker:'محاضر المحور',date:'2099-03-05'});
  const lesson=await rows('sessions').findOne({_id:'topic-lesson-8'});
  assert.equal(lesson.status,'published');assert.equal(lesson.axis,8);
  assert.equal(await rows('sessions').countDocuments(),saved+1);
  await mobile.reload();await idle(mobile);
  assert.equal(await mobile.locator('#schedule option').count(),saved+12);
  assert.match(await mobile.locator('#view').innerText(),/محاضر المحور/);
  console.log('PASS topic doors: 12 visible to everyone, information saved under a door');
  await go(admin,'people');
  await db.collection('tokens').updateMany({},{ $set:{exp:new Date(0)} });
  await admin.reload();
  await admin.locator('#gate').waitFor();
  assert.equal(await admin.locator('#who').isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('PASS linked record cleanup, expired login and no page exceptions');
  console.log('Actions:',[...clicked].join(', '));
}
try{await main()}catch(e){
  console.error(e.message,e.stack?.split('\n').filter(x=>x.includes('audit.mjs')).join('\n'),errors);
  process.exitCode=1;
  for(const p of [admin,mobile,second])if(p&&p.url()!=='about:blank')console.error(p.url(),(await p.locator('#view').innerText()).slice(0,95),await p.locator('#ferr').textContent(),await p.locator('#note').textContent());
}finally{
  await browser?.close();
  server?.close();
  await client?.close();
  await database.stop();
  process.exit(process.exitCode||0);
}
