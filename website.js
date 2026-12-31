{
const $=s=>document.querySelector(s),E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
// ===== المحتوى المأخوذ من ملف الخطة =====
// تُحفظ المحاور في السجلات برقم ترتيبها: لا تُحذف القديمة (0-5) ولا يُغيَّر الترتيب، والإضافة في النهاية فقط.
const OLD_AXES=6,defaultAxes=[['فقه التعامل مع المرضى','الرحمة، الستر، حفظ الخصوصية، أحكام زيارة المرضى'],['فقه الطوارئ الطبية','أحكام إنقاذ الحياة، التعامل مع الحالات الحرجة، الضرورات الشرعية'],['الأخلاق المهنية الإسلامية','الصدق، الأمانة، ضبط اللسان، تجنب الغيبة والنميمة'],['فقه العمل العسكري','الطاعة، الانضباط، المسؤولية، حفظ الأسرار'],['محاور إيمانية','الصبر، الاحتساب، التوكل، التعامل مع ضغوط العمل'],['محاور اجتماعية','التعاون، احترام الزملاء، إدارة الخلافات'],
['مدخل إلى الفقه الطبي',''],['مقاصد الشريعة الإسلامية',''],['القواعد الفقهية وأهم تطبيقاتها',''],['أحكام التداوي والمداواة',''],['التداوي بالمحرمات',''],['الإذن الطبي',''],['السر الطبي',''],['الضمان والمسؤولية الطبية',''],['أحكام العبادات الخاصة بالمريض والطبيب',''],['أهم الأحكام المتعلقة بالنكاح في المسائل الطبية',''],['أحكام الاحتضار والموت',''],['أحكام النوازل والمستجدات الطبية','']];
const CATS=['الأطباء العسكريون','الممرضون والفنيون الصحيون','الإداريون والأقسام المساندة','طلاب التدريب الطبي','المرضى العسكريون'];
const PLAN=[['الأهداف العامة',['تعزيز المعرفة الشرعية الأساسية لدى العاملين','ترسيخ الأخلاق المهنية الإسلامية في بيئة العمل الطبي','رفع مستوى الوعي الديني بما يتناسب مع طبيعة العمل العسكري','تطوير مهارات التعامل الإنساني مع المرضى وفق الضوابط الشرعية']],['الفئة المستهدفة',['الأطباء العسكريون','الممرضون والفنيون الصحيون','الإداريون والعاملون في الأقسام المساندة','طلاب التدريب الطبي داخل المشفى','المرضى العسكريون']],['منهجية التنفيذ',['محاضرات أسبوعية لمدة 40 - 45 دقيقة داخل قاعة المشفى','جلسات نقاش قصيرة بعد المحاضرة لطرح الأسئلة','نشرات توعوية تُوزّع شهريًا حول موضوعات شرعية مرتبطة بالعمل الطبي','رسائل توجيهية عبر البريد الداخلي أو مجموعات التواصل الخاصة بالمشفى','ورش عمل تطبيقية حول الأخلاق المهنية والتعامل مع المرضى','مجموعات تربوية على واتساب وتلغرام تُنشر فيها الأمور الدعوية','منصة شرعية للعاملين في الشؤون الطبية: مقاطع دعوية إرشادية، وتسجيل الحضور لجميع الكوادر دون إنشاء حساب','ملتقيات دعوية: محاضرة، إنشاد هادف، فقرة سؤال وجواب، هدايا رمزية']],['الموارد المطلوبة',['محاضرون متخصصون في العلوم الشرعية','قاعة مجهزة داخل المشفى','مواد تعليمية: عروض مرئية، مناشير إلكترونية، كتيبات','دعم إداري من إدارة المشفى لتنسيق الحضور']],['التقييم والمتابعة',['استبيانات دورية لقياس مدى استفادة العاملين','متابعة سلوكيات العمل عبر ملاحظات الإدارة','اختبارات قصيرة لقياس الفهم الشرعي الأساسي','اجتماعات شهرية لتطوير الخطة وتحسين المحتوى']]];
const RISK=[['ضعف الحضور','التنسيق مع الإدارة لتحديد أوقات مناسبة'],['ضغط العمل الطبي','اعتماد دروس قصيرة ومرنة'],['تنوع الخلفيات العلمية','تبسيط المحتوى الشرعي قدر الإمكان']];
const TYPES=['مقطع','نشرة شهرية','كتيب','رسالة توجيهية'];
// ===== التخزين: واجهة MongoDB إن كانت مضبوطة، وإلا فهذا المتصفح فقط =====
const COLS=['program','sessions','people','attendance','surveys','questions','library','quiz'],D=Object.fromEntries(COLS.map(c=>[c,[]]));
let ready=false,can=false,api=false,me=null,gate='',token='',writes=0,lastState='',sel='',pick={},find='',form=null;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const note=t=>$('#note').textContent=t;
let pending=0;
function progress(delta){
  pending+=delta;
  $('#activity').hidden=!pending;
  $('#view').setAttribute('aria-busy',String(!!pending));
}
function networkStatus(){
  $('#connection').hidden=!api||navigator.onLine;
}
addEventListener('offline',networkStatus);
addEventListener('online',()=>{
  networkStatus();
  if(!api)return;
  if(gate)return boot();
  if(!$('#dlg').open)load().then(calm,e=>{if(e.code!=='signed_out')note(why(e))});
});
$('.skip').onclick=e=>{e.preventDefault();$('#view').focus()};
const navSize=()=>{
  const nav=$('#nav');
  document.documentElement.style.setProperty('--nav-height',(getComputedStyle(nav).position==='fixed'?nav.offsetHeight:0)+'px');
};
if(window.ResizeObserver)new ResizeObserver(navSize).observe($('#nav'));
else addEventListener('resize',navSize);
navSize();

const ERR={quiz_changed:'تغيّر السؤال. راجع النسخة المحدّثة قبل الإجابة.',survey_closed:'لم يُفتح تقييم هذا اللقاء بعد.',too_many:'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.',wrong_login:'تعذّر تسجيل الدخول. تحقّق من اسم المستخدم وكلمة المرور.',not_listed:'هذا الاسم أو الرقم غير موجود في القائمة. تأكد من كتابته أو راجع المنظم.',weak_password:'كلمة المرور 8 أحرف على الأقل.',same_password:'اختر كلمة مرور مختلفة عن الحالية.',wrong_password:'كلمة المرور الحالية غير صحيحة.',checkin_closed:'تسجيل الحضور مغلق حاليًا. راجع منظّم اللقاء.',wrong_code:'رمز الحضور غير صحيح.',code_taken:'هذا الاسم أو الرقم موجود سابقًا.',too_many_codes:'أضف من 1 إلى 300 اسم في المرة الواحدة.',forbidden:'لا تملك صلاحية هذا الإجراء.',must_change:'غيّر كلمة المرور المؤقتة أولًا.',timeout:'استغرق الطلب وقتًا طويلًا. تحقّق من النتيجة قبل إعادة المحاولة.',server:'تعذّر الاتصال بالمنصة. حاول مرة أخرى بعد قليل.',offline:'لا يوجد اتصال. تحقق من الإنترنت ثم أعد المحاولة.'};
// ما فعله هذا الجهاز: لا حسابات للكوادر، فيُحفظ هنا حضوره وتقييماته
let my={att:{},sv:{},quiz:{}};
try{
  const stored=JSON.parse(localStorage.getItem('durus-live-my'));
  if(stored&&typeof stored==='object')my={...my,...stored};
}catch{}
for(const key of ['att','sv','quiz'])if(!my[key]||typeof my[key]!=='object')my[key]={};
const keepMy=()=>{try{localStorage.setItem('durus-live-my',JSON.stringify(my))}catch{}};
// Remove names saved by earlier releases while preserving attendance confirmations.
if(my.name||Object.values(my.att).some(x=>typeof x==='string')){
  delete my.name;
  for(const id of Object.keys(my.att))my.att[id]=true;
  keepMy();
}
pick=my.quiz||{};
my.revisions=my.revisions||{};
function syncQuiz(){
  const current=new Map(D.quiz.map(q=>[q.id,q.revision||'']));
  let changed=false;
  for(const id of Object.keys(pick)){
    if(current.get(id)===(my.revisions[id]||''))continue;
    delete pick[id];delete my.revisions[id];changed=true;
  }
  if(changed)keepMy();
}
if(!/^[a-z0-9]{12,40}$/.test(my.dev||'')){my.dev=Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('');keepMy()}
let bye='';const calm=()=>note(bye); // رسالة انتهاء الجلسة تبقى حتى الخطوة التالية
const why=e=>/^(db_|not_configured|no_api)/.test(e?.code)?ERR.server:ERR[e?.code]||'لم تُقبل البيانات. راجعها ثم أعد المحاولة.';
// ===== الخروج التلقائي بعد 5 دقائق بلا نشاط =====
const IDLE=5*60e3;let last=Date.now(),sent=0,warned=false;
const lastAct=()=>{let t=0;try{t=+sessionStorage.getItem('durus-last')||0}catch{}return Math.max(last,t)};
const touch=e=>{if(!token)return;const n=Date.now();if(n-lastAct()>=IDLE)return idle();if(n-last>1000||warned){last=n;try{sessionStorage.setItem('durus-last',n)}catch{}}if(warned&&!$('#toast').contains(e.target)){warned=false;$('#toast').classList.remove('on')}};
function idle(){
  if(!api||!token)return;const left=IDLE-(Date.now()-lastAct());
  if(left<=0){warned=false;$('#toast').classList.remove('on');call('logout').catch(()=>{});signOut(true)}
  else if(left<=60e3&&!warned){warned=true;toast('سيتم تسجيل خروجك خلال دقيقة',()=>{},'البقاء',left)}
  else if(left>60e3&&warned){warned=false;$('#toast').classList.remove('on')}
}
for(const e of['pointerdown','keydown','input','wheel','touchmove'])addEventListener(e,touch,{passive:true,capture:true});
setInterval(idle,1000);
async function call(action,o={}){
  if(navigator.onLine===false)throw{code:'offline'};
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  const la=lastAct(),active=la>sent,auth=token;
  try{
    const response=await fetch('/api/app',{
      method:'POST',signal:controller.signal,cache:'no-store',redirect:'error',
      headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},
      body:JSON.stringify({...o,action,active})
    });
    const result=await response.json().catch(()=>null);
    if(auth!==token)throw{code:'signed_out'};
    if(response.ok&&result){
      if(active&&auth)sent=Math.max(sent,la);
      return result;
    }
    if(result?.error==='signed_out'&&auth)signOut(true);
    throw{code:result?.error||([404,405].includes(response.status)?'no_api':'server')};
  }catch(e){
    if(controller.signal.aborted)throw{code:'timeout'};
    if(typeof e.code==='string')throw e;
    throw{code:navigator.onLine?'server':'offline'};
  }finally{clearTimeout(timer)}
}
const setToken=t=>{token=t;try{t?sessionStorage.setItem('durus-token',t):sessionStorage.removeItem('durus-token')}catch{}};
function signOut(expired){
  bye=expired?'انتهت الجلسة بعد 5 دقائق بلا نشاط. سجّل الدخول من جديد.':'';setToken('');me=null;can=false;lastState='';
  if(expired&&(!location.hash||location.hash==='#people'))history.replaceState(null,'','#admin');
  for(const c of COLS)D[c]=[];sel='';D.open=[];D.results=[];if($('#dlg').open)$('#dlg').close();calm();draw();load().catch(()=>{});
}
function apply(st){
  if(token&&!st.me)return signOut(true);
  const k=JSON.stringify([st,today(),st.open?.filter(o=>o.exp>Date.now()).map(o=>o.sid)]);ready=true;gate='';if(k===lastState)return;lastState=k;
  for(const c of COLS)D[c]=st[c]||[];D.open=st.open;D.results=st.results||[];me=st.me;can=!!me;if(!me?.must)syncQuiz();draw();
  if(me?.must&&!$('#dlg').open)open('password','');
}
let loading;
function load(){
  if(loading?.revision===writes&&loading.auth===token)return loading.request;
  const current={revision:writes,auth:token};
  loading=current;
  current.request=call('state').then(st=>{
    if(loading===current&&current.revision===writes&&current.auth===token)apply(st);
  }).finally(()=>{if(loading===current)loading=null});
  return current.request;
}
let tick=0;const poll=()=>{idle();if(!navigator.onLine||pending)return;if(api&&token&&$('#dlg').open&&lastAct()>sent)call('ping').catch(()=>{});if(api&&!gate&&!document.hidden&&!$('#dlg').open&&(token||tick++%2===0))load().then(calm,e=>{if(e.code!=='signed_out')note(why(e))})};
setInterval(poll,30000);document.addEventListener('visibilitychange',poll);
// ينفّذ الإجراء على الخادم ثم يعيد تحميل البيانات
async function act(a,o,quiet){
  progress(1);writes++;
  try{
    const result=await call(a,o);
    writes++;
    try{await load();calm()}
    catch(e){if(e.code!=='signed_out')note('تم الحفظ، لكن تعذّر تحديث العرض. حدّث الصفحة عند عودة الاتصال.')}
    return result;
  }catch(e){
    writes++;
    if(e.code!=='signed_out'){note(why(e));if(quiet)draw()}
    return null;
  }finally{progress(-1)}
}
async function save(c,id,o){
  if(!ready)return note('ما زالت البيانات قيد التحميل، حاول بعد لحظات.'),false;
  const {id:_,...body}=o||{};
  if(api){
    if(c==='attendance')return!!await act('att',{sid:id.slice(0,id.lastIndexOf('_')),pid:id.slice(id.lastIndexOf('_')+1),on:!!o},1);
    if(c==='surveys'){if(!o)return!!await act('del',{col:'surveys',id});const ok=!!await act('survey',{sid:body.sid,rating:body.rating,note:body.note,dev:my.dev});if(ok){my.sv[body.sid]={rating:body.rating,note:body.note};keepMy()}return ok}
    if(c==='people')return!!await act('editPerson',{id,code:body.name,cat:body.cat});
    if(c==='questions'&&!can)return!!await act('ask',{text:body.text,axis:body.axis});
    return!!await(o?act('save',{col:c,id,data:body}):act('del',{col:c,id}));
  }
  try{D[c]=D[c].filter(x=>x.id!==id);if(o)D[c].push({id,...body});localStorage.setItem('durus-live-'+c,JSON.stringify(D[c]));draw();return true}
  catch{note('تعذّر الحفظ في هذا المتصفح.');return false}
}
async function remove(c,id){
  if(!await save(c,id,null))return;
  if(!api&&c==='sessions')for(const key of ['attendance','surveys']){
    D[key]=D[key].filter(r=>r.sid!==id);localStorage.setItem('durus-live-'+key,JSON.stringify(D[key]));
  }
  draw();toast('تم الحذف')
}
let tt;function toast(t,undo,label='تراجع',ms=6000){const el=$('#toast');el.firstElementChild.textContent=t;el.lastElementChild.hidden=!undo;el.lastElementChild.textContent=label;el.lastElementChild.onclick=()=>{undo?.();el.classList.remove('on')};el.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>el.classList.remove('on'),ms)}
async function boot(){
  if(pending)return;
  progress(1);
  try{await initialize()}finally{progress(-1);networkStatus()}
}
async function initialize(){
  try{localStorage.removeItem('durus-token');localStorage.removeItem('durus-last')}catch{}
  try{token=sessionStorage.getItem('durus-token')||''}catch{}
  if(location.hash==='#privacy'){$('#hero').hidden=true;$('#view').innerHTML=V.privacy()}
  note('جارٍ التحميل…');
  try{api=true;networkStatus();await load();return calm()}
  catch(e){
    if(location.protocol!=='file:'&&(e.code!=='no_api'||!(location.hostname.endsWith('.github.io')||['localhost','127.0.0.1'].includes(location.hostname)))){gate='retry';note(why(e));return draw()}
  }
  api=false;can=true;gate='';ready=true;
  for(const c of COLS)try{D[c]=JSON.parse(localStorage.getItem('durus-live-'+c))||[]}catch{}
  note('البيانات محفوظة في هذا المتصفح فقط، ولا يراها الآخرون.');draw();
}
// ===== أدوات =====
const today=()=>{const d=new Date;return[d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-')};
const loc=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const fmt=(s,w)=>s?new Intl.DateTimeFormat('ar-SY-u-nu-latn',{day:'numeric',month:'long',year:'numeric',...(w?{weekday:'long'}:{})}).format(loc(s)):'لم يُحدَّد التاريخ';
// لكل محور بلا لقاء باب ظاهر للجميع. يصبح لقاءً محفوظًا بالمعرّف نفسه عند إضافة معلوماته.
const topicDoors=()=>axes().map((a,axis)=>({id:'topic-lesson-'+axis,soon:true,status:'soon',title:a[0],date:'',time:'',place:'',speaker:'',method:'',notes:'',axis,n:100+axis}))
  .filter(t=>t.axis>=OLD_AXES&&!D.sessions.some(s=>s.axis===t.axis||s.id===t.id));
const sess=()=>[...D.sessions,...topicDoors()].sort((a,b)=>(a.n??99)-(b.n??99)||a.title.localeCompare(b.title,'ar'));
const saved=()=>sess().filter(s=>!s.soon);
const upcoming=()=>sess().filter(s=>s.status==='published'&&s.date&&s.date>=today())
  .sort((a,b)=>(a.date+(a.time||'24:00')).localeCompare(b.date+(b.time||'24:00')))[0];
const heldSession=s=>s.status==='completed';
const statusLabel=s=>s.status==='draft'?'مسودة':heldSession(s)?'منتهٍ':isOpen(s.id)?'تسجيل الحضور مفتوح':!s.date?'سيُعلَن الموعد قريبًا':s.date===today()?'اليوم':s.date<today()?'بانتظار تأكيد الانتهاء':'قادم';
const att=(s,p)=>D.attendance.some(a=>a.id===s+'_'+p);
const nAtt=s=>D.people.filter(p=>att(s,p.id)).length;
const pct=(a,b)=>b?Math.round(a/b*100):0;
const bar=(l,a,b)=>`<div class="br"><span>${E(l)}</span><div class="bar"><i style="width:${pct(a,b)}%"></i></div><span>${pct(a,b)}%</span></div>`;
const B=(act,t,id='',cls='')=>can?`<button type="button" class="${cls}" data-act="${act}" data-id="${E(id)}">${t}</button>`:'';
const BA=(...a)=>{const c=can;can=true;const x=B(...a);can=c;return x};
const isOpen=id=>(D.open||[]).find(o=>o.sid===id&&o.exp>Date.now());
const empty=(t,b='')=>`<div class="empty"><p>${t}</p>${b?`<div class="row" style="margin-top:12px">${b}</div>`:''}</div>`;
const head=(t,b='')=>`<div class="row sp head"><h2>${t}</h2><div class="row">${b}</div></div>`;
const program=id=>D.program.find(p=>p.id===id);
const axes=()=>defaultAxes.map(([title,body],i)=>{
  const topic=program('topic'+i);
  return topic?[topic.title,topic.body]:[title,body];
});
const ax=i=>axes()[i]?.[0]||'عام';
const topicList=()=>`<h2 style="margin-top:36px">محاور الدروس</h2><div class="axes">${axes().map(([title,body],i)=>i<OLD_AXES?'':`<div><h3>${E(title)}</h3>${body?`<p>${E(body)}</p>`:''}${B('topic','تعديل المحور','topic'+i,'lnk')}</div>`).join('')}</div>`;

const checkPanel=s=>{if(s.status!=='published')return '';const o=isOpen(s.id);return`<div class="empty" style="margin:0 0 20px">${o?`<p>رمز الحضور، اعرضه في القاعة:</p><p class="big" dir="ltr" style="letter-spacing:.12em;margin:10px 0">${E(o.code)}</p><p class="small mute">يُغلق تلقائيًا الساعة ${E(new Date(o.exp).toLocaleTimeString('ar-SY-u-nu-latn',{hour:'numeric',minute:'2-digit'}))}</p>${B('closecheck','إغلاق التسجيل',s.id)}`:`<p style="margin-bottom:12px">افتح التسجيل ليُدخل الحاضرون رمزًا من هواتفهم خلال ساعتين.</p>${B('opencheck','فتح تسجيل الحضور',s.id,'pri')}`}</div>`};
const mine=s=>heldSession(s)&&!my.att[s.id]?empty('انتهى اللقاء وأُغلق تسجيل الحضور.'):`<section><h3>تسجيل الحضور</h3>${my.att[s.id]?`<div class="empty"><b>تم تسجيل حضورك في هذا اللقاء.</b></div>`:isOpen(s.id)?`<div class="empty"><p style="margin-bottom:12px">أدخل اسمك أو رقمك الوظيفي والرمز المعروض في القاعة.</p>${BA('checkin','تسجيل حضوري',s.id,'pri')}</div>`:empty('لم يُفتح تسجيل الحضور بعد. يفتحه المنظم عند بدء اللقاء.')}</section>`;
const mySurvey=s=>{if(!heldSession(s))return empty('يتاح التقييم بعد انتهاء اللقاء.');const m=my.sv[s.id];return`<div class="row sp"><h3>مدى الاستفادة</h3>${BA('survey',m?'تعديل تقييمي':'تقييم اللقاء',s.id)}</div>${m?`<p style="margin:12px 0"><span class="big">${E(m.rating)}</span> من 5</p><p>شكرًا، وصل تقييمك إلى الإدارة.</p>${m.note?`<p class="mute">${E(m.note)}</p>`:''}`:empty('أخبرنا بمدى استفادتك. التقييم بلا اسم.')}`};
const account=()=>api?`<section style="margin-top:44px;border-top:1px solid var(--line);padding-top:18px"><p>حسابك: <b>${E(me.name)}</b></p><div class="row" style="margin-top:10px">${B('password','تغيير كلمة المرور')}</div></section>`:'';
const eye=(id,x)=>`<span class="pw">${x}<button type="button" data-act="eye" data-id="${id}" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button></span>`;
const field=(id,l,t,a='')=>{const x=`<input id="${id}" name="${id.slice(2)}" type="${t}" required ${a}>`;return`<label for="${id}" style="display:block;margin-top:14px;font-weight:500">${l}</label>${t==='password'?eye(id,x):x}`};
const GATE={retry:()=>`<div class="empty"><p style="margin-bottom:12px">تعذّر تحميل البيانات.</p><button type="button" class="pri" data-act="retry">إعادة المحاولة</button></div>`};
// ===== الأقسام =====
// نتائج الاختبار (للإدارة): عدد من اختار كل خيار، بلا أسماء
const qres=q=>{const n=(D.results||[]).find(r=>r.qid===q.id)?.n||[0,0,0,0],t=n.reduce((a,b)=>a+b,0);return{n,t,ok:n[+q.correct]||0}};
const quizTotals=()=>D.quiz.reduce((a,q)=>{const r=qres(q);a.t+=r.t;a.ok+=r.ok;return a},{t:0,ok:0});
function quizResults(){
  const T=quizTotals();
  return head('نتائج الاختبار',B('quiz','إضافة سؤال','','pri'))+(D.quiz.length?`<p class="mute">تصل إجابات الحاضرين بلا أسماء. كل جهاز يُحسب مرة واحدة في كل سؤال.</p>
  <div class="kpi"><a href="#quiz"><b>${D.quiz.length}</b>عدد الأسئلة</a><a href="#quiz"><b>${T.t}</b>عدد الإجابات</a><a href="#quiz"><b>${T.t?pct(T.ok,T.t)+'%':'-'}</b>نسبة الإجابات الصحيحة</a></div>
  <ul class="list">${D.quiz.map(q=>{const r=qres(q);return`<li><small class="mute">${E(ax(q.axis))}</small><h3>${E(q.text)}</h3><p class="mute small" style="margin:4px 0 8px">${r.t?`أجاب ${r.t}، أصاب منهم ${pct(r.ok,r.t)}%`:'لم يُجب أحد بعد.'}</p>${(q.opts||[]).map((o,i)=>bar((i===+q.correct?'✓ ':'')+o,r.n[i]||0,r.t)).join('')}<div>${B('quiz','تعديل',q.id,'lnk')}${B('del','حذف','quiz/'+q.id,'lnk del')}</div></li>`}).join('')}</ul>`:empty('لا توجد أسئلة بعد. أضف أسئلة لكل محور، ثم تظهر هنا نتائج الحاضرين.',B('quiz','إضافة سؤال','','pri')))
}
const quizCard=()=>{const T=quizTotals(),hard=D.quiz.map(q=>({q,...qres(q)})).filter(x=>x.t).sort((a,b)=>a.ok/a.t-b.ok/b.t)[0];
  return`<h3 style="margin-top:32px">نتائج الاختبار</h3>${T.t?`<p style="margin:8px 0">${T.t} إجابة، الصحيح منها <b>${pct(T.ok,T.t)}%</b></p>${hard?`<p class="mute small">أصعب سؤال: ${E(hard.q.text)} (${pct(hard.ok,hard.t)}% أصابوا)</p>`:''}`:'<p class="mute">لم يُجب أحد عن الاختبار بعد.</p>'}<a class="btn" href="#quiz" style="margin-top:10px">عرض النتائج</a>`};
const invitation=s=>['السلام عليكم ورحمة الله وبركاته','ندعوكم إلى لقاء «'+s.title+'»',fmt(s.date,1),s.time&&'الساعة '+s.time,s.place&&'المكان: '+s.place,s.speaker&&'المحاضر: '+s.speaker,location.origin+location.pathname+'#sessions/'+s.id].filter(Boolean).join('\n');
const filterBox=()=>'<input type="search" id="filter" aria-label="ابحث بالعنوان أو الموضوع" placeholder="ابحث بالعنوان أو الموضوع" style="margin-top:16px"><p id="noResults" hidden>لا توجد نتائج مطابقة.</p>';
const V={
privacy:()=>$('#policy').innerHTML,
login:()=>`<form id="gate" style="max-width:420px;margin:auto"><h2>دخول الإدارة</h2><p class="mute">للمنظم فقط. لا تحتاج الكوادر إلى حساب.</p>${field('g-code','اسم المستخدم','text','autocomplete="username" autocapitalize="none"')}${field('g-password','كلمة المرور','password','autocomplete="current-password"')}<p id="gerr" class="del" role="alert" style="margin-top:10px"></p><button class="pri" style="width:100%;margin-top:14px;min-height:50px">دخول</button></form>`,
admin(){
  const S=sess(),held=S.filter(heldSession),P=D.people,Q=D.questions.filter(q=>!q.answer),sv=D.surveys,words=sv.filter(x=>x.note).slice(0,5),n=upcoming();
  const rate=pct(held.reduce((t,s)=>t+nAtt(s.id),0),held.length*P.length),avg=sv.length?(sv.reduce((t,x)=>t+(+x.rating||0),0)/sv.length).toFixed(1):'-';
  return head('لوحة الإدارة',B('person','إضافة كوادر','','pri')+B('addsess','إضافة لقاء'))+`<p class="mute">أهلًا ${E(me.name)}</p>
  <div class="kpi"><a href="#people"><b>${P.length}</b>عدد الكوادر</a><a href="#people"><b>${held.length&&P.length?rate+'%':'-'}</b>متوسط الحضور</a><a href="#questions" class="${Q.length?'hot':''}"><b>${Q.length}</b>أسئلة بلا إجابة</a><a href="#sessions"><b>${avg}</b>متوسط التقييم من 5</a></div>
  <div class="two" style="margin-top:0"><section><h3>اللقاء القادم</h3>${n?`<p style="margin:8px 0 16px"><b>${E(n.title)}</b><br><span class="mute">${E(fmt(n.date,1))}${n.time?'، '+E(n.time):''}، ${E(n.place)}</span></p>${checkPanel(n)}<div class="row">${B('edit','تعديل اللقاء',n.id)}<button type="button" data-act="invite" data-id="${E(n.id)}">نسخ الدعوة</button></div>`:empty('لا يوجد لقاء مجدول.','<a class="btn" href="#sessions">إدارة اللقاءات</a>')}
  <h3 style="margin-top:32px">الحضور في كل لقاء</h3>${held.length?held.map(s=>bar(s.title,nAtt(s.id),P.length)).join(''):'<p class="mute">تظهر النسب عند تحديد حالة اللقاء «منتهٍ».</p>'}</section>
  <section><h3>أسئلة تنتظر الإجابة</h3>${Q.length?`<ul class="list">${Q.slice(0,5).map(q=>`<li>${E(q.text)}<div>${B('answer','كتابة الإجابة',q.id,'lnk')}</div></li>`).join('')}</ul>${Q.length>5?'<a class="btn" href="#questions">عرض كل الأسئلة</a>':''}`:'<p class="mute">لا أسئلة معلّقة.</p>'}
  <h3 style="margin-top:32px">من آراء الحاضرين</h3>${words.length?`<ul class="list">${words.map(x=>`<li>${E(x.note)}<br><small class="mute">${E((S.find(s=>s.id===x.sid)||{}).title||'')}، ${E(x.rating)} من 5</small></li>`).join('')}</ul>`:'<p class="mute">لا ملاحظات بعد.</p>'}
  ${quizCard()}
  <h3 style="margin-top:32px">إدارة المحتوى</h3><div class="row" style="margin-top:10px">${B('lib','إضافة مادة للمكتبة')}${B('quiz','إضافة سؤال اختبار')}<button type="button" data-act="report">نسخ تقرير الحضور</button><a class="btn" href="#plan">خطة العمل</a></div></section></div>${account()}`},
sessions(){
  const s=sess().find(x=>x.id===sel)||sess()[0],sv=D.surveys.filter(x=>x.sid===s.id),avg=sv.length?(sv.reduce((t,x)=>t+(+x.rating||0),0)/sv.length).toFixed(1):'';
  const share=s.status==='published'&&s.date&&s.date>=today();
  const topic=axes()[s.axis],description=topic?.[1]||topic?.[0];
  return head("تفاصيل اللقاء",B('edit',s.soon?'إضافة معلومات اللقاء':'تعديل اللقاء',s.id,s.soon?'pri':'')+(share?`<button type="button" data-act="invite" data-id="${E(s.id)}">نسخ الدعوة</button><a class="btn" href="https://wa.me/?text=${encodeURIComponent(invitation(s))}" target="_blank" rel="noopener noreferrer">واتساب</a>`:''))+
  `<h3 class="lesson-title">${E(s.title)}</h3>
  ${description&&description!==s.title?`<p class="mute">${E(description)}</p>`:''}
  <dl class="facts"><div><dt>التاريخ</dt><dd>${E(fmt(s.date,1))}</dd></div><div><dt>الساعة</dt><dd>${E(s.time||'لم تُحدَّد')}</dd></div><div><dt>المكان</dt><dd>${E(s.place||'لم يُحدَّد')}</dd></div><div><dt>المحاضر</dt><dd>${E(s.speaker||'لم يُحدَّد')}</dd></div><div><dt>أسلوب التقديم</dt><dd>${E(s.method||'لم يُحدَّد')}</dd></div></dl>
  ${s.notes?`<p style="white-space:pre-wrap;max-width:70ch">${E(s.notes)}</p>`:''}
  ${s.soon?empty(can?'هذا الباب ظاهر للجميع. أضف الموعد والمحاضر وعناصر الدرس من زر «إضافة معلومات اللقاء».':'ستُعلَن تفاصيل هذا اللقاء قريبًا.'):s.status==='draft'?empty('هذه مسودة لا تظهر للحاضرين. غيّر الحالة إلى منشور لإتاحة اللقاء.'):`<div class="two">${api&&!can?mine(s):`<section>${api?checkPanel(s):''}<div class="row sp"><h3>الحضور</h3><b>${nAtt(s.id)} من ${D.people.length}</b></div>${D.people.length>8?`<input id="find" type="search" aria-label="بحث في الأسماء" placeholder="ابحث عن اسم أو رقم" value="${E(find)}" style="margin:10px 0">`:''}${D.people.length?D.people.filter(p=>D.people.length<9||p.name.includes(find)).map(p=>`<label class="chk"><input type="checkbox" id="c-${E(s.id)}-${E(p.id)}" data-att="${E(p.id)}" data-sid="${E(s.id)}" ${att(s.id,p.id)?'checked':''} ${can?'':'disabled'}><span>${E(p.name)}<br><small class="mute">${E(CATS[p.cat])}</small></span></label>`).join(''):empty('أضف الكوادر أولًا، ثم سجّل حضورهم هنا بلمسة واحدة.',B('person','إضافة أسماء','','pri'))}</section>`}
  <section>${api&&!can?mySurvey(s):`<div class="row sp"><h3>تقييم اللقاء</h3>${api||!heldSession(s)?'':B('survey','تقييم اللقاء',s.id)}</div>${sv.length?`<p style="margin:12px 0"><span class="big">${avg}</span> من 5 <span class="mute">(عدد التقييمات: ${sv.length})</span></p>${[5,4,3,2,1].map(r=>bar(r+' من 5',sv.filter(x=>+x.rating===r).length,sv.length)).join('')}<ul class="list">${sv.filter(x=>x.note).map(x=>`<li>${E(x.note)}${api?`<div>${B('del','حذف','surveys/'+x.id,'lnk del')}</div>`:''}</li>`).join('')}</ul>`:empty('لا توجد تقييمات لهذا اللقاء بعد.')}`}</section></div>`}
  <div class="row" style="margin-top:28px">${B('addsess','إضافة لقاء')}${saved()[0]?.date&&saved().some(x=>!x.date)?B('weekly','توزيع التواريخ الناقصة أسبوعيًا'):''}${s.soon?'':B('del','حذف هذا اللقاء','sessions/'+s.id,'del')}</div>`},
people(){
  const held=sess().filter(heldSession),L=D.people.filter(p=>p.name.includes(find)).sort((a,b)=>a.name.localeCompare(b.name,'ar'));
  return head('الكوادر والحضور',B('person','إضافة أسماء','','pri')+(D.people.length?'<button type="button" data-act="report">نسخ تقرير الحضور</button>':''))+
  (D.people.length?`<div class="two"><section><label for="find" class="small mute">بحث</label><input id="find" type="search" value="${E(find)}" placeholder="اسم أو رقم"><ul class="list">${L.map(p=>`<li class="row sp"><span><b>${E(p.name)}</b><br><small class="mute">${E(CATS[p.cat])}، حضر ${held.filter(s=>att(s.id,p.id)).length} من ${held.length}</small></span><span>${B('person','تعديل',p.id,'lnk')}${api?B('delperson','حذف',p.id,'lnk del'):B('del','حذف','people/'+p.id,'lnk del')}</span></li>`).join('')||'<li>لا نتائج.</li>'}</ul></section>
  <section><h3>نسبة الحضور لكل لقاء</h3>${held.length?held.map(s=>bar(s.title,nAtt(s.id),D.people.length)).join(''):'<p class="mute">تظهر النسب عند تحديد حالة اللقاء «منتهٍ».</p>'}<h3 style="margin-top:28px">نسبة الحضور لكل فئة</h3>${CATS.map((c,i)=>{const g=D.people.filter(p=>+p.cat===i);return g.length&&held.length?bar(c,held.reduce((t,s)=>t+g.filter(p=>att(s.id,p.id)).length,0),g.length*held.length):`<p class="small mute">${c}: ${g.length?'مسجّل '+g.length:'لا أحد بعد'}</p>`}).join('')}</section></div>`:empty('لم يُسجَّل أحد بعد. يمكنك لصق قائمة كاملة، كل اسم أو رقم وظيفي في سطر.'))},
questions(){
  const L=[...D.questions].sort((a,b)=>!!a.answer-!!b.answer||(b.at||0)-(a.at||0));
  return head('سؤال وجواب',BA('ask','طرح سؤال','','pri'))+'<p class="mute">يرجى عدم ذكر أسماء المرضى أو أي تفاصيل تكشف هويتهم. تُرسل الأسئلة بلا اسم، ويجيب عنها محاضر مختص في العلوم الشرعية.'+(api&&!can?' يظهر سؤالك وجوابه للجميع بعد الردّ عليه.':'')+'</p>'+(L.length?filterBox()+`<ul class="list">${L.map(q=>`<li><small class="mute">${E(ax(q.axis))}</small><h3>${E(q.text)}</h3>${q.answer?`<p style="white-space:pre-wrap;margin-top:6px">${E(q.answer)}</p>${q.by?`<small class="mute">أجاب: ${E(q.by)}</small>`:''}`:'<p class="del">بانتظار الإجابة</p>'}<div>${B('answer',q.answer?'تعديل الإجابة':'كتابة الإجابة',q.id,'lnk')}${B('del','حذف','questions/'+q.id,'lnk del')}</div></li>`).join('')}</ul>`:empty('لا توجد أسئلة منشورة بعد. يمكنك طرح سؤالك الآن.'))},
library(){
  return head('المكتبة',B('lib','إضافة مادة','','pri'))+'<p class="mute">مقاطع دعوية، نشرات شهرية، كتيبات، ورسائل جاهزة للنشر في مجموعات واتساب وتلغرام.</p>'+(D.library.length?filterBox()+TYPES.map((t,i)=>{const L=D.library.filter(x=>+x.type===i);return L.length?`<h3 style="margin-top:28px">${t}</h3><ul class="list">${L.map(x=>`<li><b>${E(x.title)}</b> <small class="mute">${E(ax(x.axis))}</small>${x.body?`<p style="white-space:pre-wrap">${E(x.body)}</p>`:''}<div class="row">${/^https:\/\//.test(x.url)?`<a class="btn" href="${E(x.url)}" target="_blank" rel="noopener">فتح الرابط</a>`:''}<button type="button" data-act="share" data-id="${E(x.id)}">نسخ للنشر</button>${B('lib','تعديل',x.id,'lnk')}${B('del','حذف','library/'+x.id,'lnk del')}</div></li>`).join('')}</ul>`:''}).join(''):empty(can?'أضف أول مادة للمكتبة.':'ستُتاح المواد التعليمية هنا فور نشرها.'))},
quiz(){
  if(api&&can)return quizResults();
  const done=D.quiz.filter(q=>q.id in pick),ok=done.filter(q=>pick[q.id]===+q.correct).length;
  return head('اختبارات قصيرة',B('quiz','إضافة سؤال','','pri'))+(D.quiz.length?`${done.length?`<div class="empty" style="margin:16px 0"><p>نتيجتك</p><p class="big" style="margin:6px 0">${ok} من ${done.length}</p><p class="mute small">${done.length<D.quiz.length?`أجبت عن ${done.length} من ${D.quiz.length} أسئلة. `:'أجبت عن كل الأسئلة. '}تُحفظ نتيجتك على هذا الجهاز، ويظهر للمنظّم ملخّص الإجابات دون أسماء.</p><button type="button" class="lnk" data-act="reset">إعادة الاختبار</button></div>`:'<p>اختر إجابة لتعرف النتيجة مباشرة. يظهر للمنظّم ملخّص الإجابات دون أسماء.</p>'}<ul class="list">${D.quiz.map(q=>`<li><small class="mute">${E(ax(q.axis))}</small><h3>${E(q.text)}</h3>${(q.opts||[]).map((o,i)=>{const p=pick[q.id],a=p!=null;return`<button type="button" class="opt ${a&&i===+q.correct?'ok':a&&p===i?'no':''}" data-act="pick" data-id="${E(q.id)}" data-i="${i}" ${a?'disabled':''}>${E(o)}${a&&i===+q.correct?' (الإجابة الصحيحة)':a&&p===i?' (إجابتك)':''}</button>`}).join('')}<div>${B('quiz','تعديل',q.id,'lnk')}${B('del','حذف','quiz/'+q.id,'lnk del')}</div></li>`).join('')}</ul>`:empty('ستظهر الاختبارات هنا بعد نشرها.'))},
plan(){
  const custom=program('plan');
  return head('خطة العمل',B('program','تعديل الخطة','plan','pri'))+
    (custom?`<p style="white-space:pre-wrap;max-width:70ch">${E(custom.body)}</p>`:`<p style="max-width:70ch;margin-top:10px">${planIntro}</p><div class="axes">${PLAN.map(p=>`<div><h3>${p[0]}</h3><ul class="pl">${p[1].map(x=>`<li>${x}</li>`).join('')}</ul></div>`).join('')}<div><h3>المخاطر وطرق معالجتها</h3>${RISK.map(r=>`<p style="margin-top:12px"><b class="del">${r[0]}</b><br>${r[1]}</p>`).join('')}</div></div><p style="max-width:70ch;margin-top:32px">${planEnd}</p>`)+topicList()}};

const theme=$('#theme');
function setTheme(dark){
  document.documentElement.dataset.theme=dark?'dark':'light';
  theme.setAttribute('aria-pressed',String(dark));
  theme.setAttribute('aria-label','الوضع الداكن');
  theme.querySelector('path').setAttribute('d',dark
    ? 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0'
    : 'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z');
}
let dark=matchMedia('(prefers-color-scheme: dark)').matches;
try{const pref=localStorage.getItem('durus-theme');if(pref)dark=pref==='dark'}catch{}
setTheme(dark);
theme.onclick=()=>{
  setTheme(document.documentElement.dataset.theme!=='dark');
  try{localStorage.setItem('durus-theme',document.documentElement.dataset.theme)}catch{}
};

const shortcuts=[['questions','اطرح سؤالًا'],['library','المكتبة'],['quiz','اختبر نفسك'],['plan','خطة الدروس']];
for(const [route,label] of shortcuts){
  const link=$(`nav a[href="#${route}"]`).cloneNode(true);
  link.lastChild.textContent=label;
  const arrow=document.createElement('span');
  arrow.setAttribute('aria-hidden','true');
  arrow.textContent='←';
  link.append(arrow);
  $('.quick').append(link);
}
$('#details').onclick=()=>{
  $('#view').focus({preventScroll:true});
  $('#view').scrollIntoView({block:'start'});
};
function renderFeature(s){
  $('.status').textContent=statusLabel(s);
  $('.scene h1').textContent=s.title;
  $('#next').textContent=[s.date&&fmt(s.date,1),s.time,s.place].filter(Boolean).join('  ·  ')||s.method||'';
  const primary=$('#primary');
  let action='';
  if(api&&!can){
    if(heldSession(s))action=BA('survey',my.sv[s.id]?'تعديل تقييمي':'تقييم اللقاء',s.id,'gold');
    else if(isOpen(s.id))action=my.att[s.id]?'<strong>✓ تم تسجيل حضورك</strong>':BA('checkin','تسجيل حضوري',s.id,'gold');
  }
  primary.hidden=!action;
  primary.innerHTML=action;
  $('.quick a[href="#questions"]').childNodes[1].textContent=can?'الأسئلة':'اطرح سؤالًا';
  $('.quick a[href="#quiz"]').childNodes[1].textContent=can?'الاختبارات':'اختبر نفسك';
}
// Keep horizontal swiping on the featured lesson without blocking vertical scrolling.
const scene=$('.scene');
let swipeStart;
scene.addEventListener('pointerdown',e=>{
  swipeStart=null;
  if(!e.isPrimary||e.button!==0||e.target.closest('button'))return;
  swipeStart=e;
  scene.setPointerCapture(e.pointerId);
});
scene.addEventListener('pointercancel',()=>{swipeStart=null});
scene.addEventListener('pointerup',e=>{
  if(swipeStart?.pointerId!==e.pointerId)return;
  const dx=e.clientX-swipeStart.clientX,dy=e.clientY-swipeStart.clientY;
  swipeStart=null;
  if(Math.abs(dx)>50&&Math.abs(dx)>2*Math.abs(dy)){
    $('.swipe [data-id="'+(dx>0?1:-1)+'"]').click();
  }
});

const view=()=>{let h=location.hash.slice(1);if(h.startsWith('sessions/'))h='sessions';if(h==='login')h='admin';if(!Object.hasOwn(V,h))h='';if(!api)return V[h]&&!['admin','login'].includes(h)?h:'sessions';if(h==='admin'||!h)return can?'admin':h?'login':'sessions';return V[h]&&(can||h!=='people')?h:'sessions'};
function draw(){
  const v=view(),f=document.activeElement?.id,pos=f==='find'?$('#find').selectionStart:0;
  const previousFilter=$('#view').dataset.route===v?$('#filter')?.value:'';
  $('#view').dataset.route=v;
  $('#nav').hidden=!!gate;$('#who').hidden=!(api&&me&&!gate);$('#who span').textContent=me?me.name+' (الإدارة)':'';$('nav a[href="#people"]').hidden=api&&!can;
  $('#foot a[href="#admin"]').hidden=!api||can||!!gate||v==='login';
  $('#foot a[href="#privacy"]').hidden=v==='privacy';
  $('#foot').hidden=!$('#foot a:not([hidden])');
  $('#navadm').hidden=!(api&&can);$('#nav').classList.toggle('adm',api&&can);if(gate){$('#hero').hidden=true;$('#view').innerHTML=v==='privacy'?V.privacy():GATE[gate]();return}
  const S=sess(),u=upcoming();
  if(!sel&&location.hash.startsWith('#sessions/'))sel=location.hash.slice(10);
  if(!S.some(s=>s.id===sel))sel=(S.find(s=>isOpen(s.id))||u||S[0])?.id||'';
  $('.chooser').hidden=S.length<2;
  const schedule=$('#schedule');
  schedule.hidden=S.length<2;
  schedule.innerHTML=S.map(s=>`<option value="${E(s.id)}">${E(statusLabel(s))} · ${E(s.title)}</option>`).join('');
  schedule.value=sel;
  $('#hero').hidden=v!=='sessions';
  document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  const at=S.findIndex(s=>s.id===sel);
  if(v==='sessions'&&at>=0)renderFeature(S[at]);
  $('#dots').textContent=(at+1)+' / '+S.length;
  document.querySelectorAll('[data-act=go]').forEach(b=>b.disabled=!S[at+ +b.dataset.id]);
  if(!(v==='login'&&$('#gate'))&&!(v==='privacy'&&$('#view .policy')))$('#view').innerHTML=V[v]();
  if(previousFilter&&$('#filter')){
    $('#filter').value=previousFilter;
    $('#filter').dispatchEvent(new Event('input',{bubbles:true}));
  }
  if(f&&!$('#dlg').open){const e=document.getElementById(f);e?.focus({preventScroll:true});if(f==='find')e?.setSelectionRange(pos,pos)}
}
// ===== النماذج =====
const axO=now=>[['-1','عام'],...axes().map((a,i)=>[i,a[0]]).filter(([i])=>i>=OLD_AXES||i===now)];
const planIntro='تأتي هذه الخطة بهدف تعزيز الوعي الشرعي والأخلاقي لدى العاملين في الشؤون الطبية، بما ينعكس إيجابًا على أدائهم المهني، ويعزز روح الانضباط، الرحمة، واحترام القيم الإسلامية في التعامل مع المرضى والزملاء.',planEnd='تهدف هذه الخطة إلى بناء بيئة عمل صحية تجمع بين المهنية الطبية والقيم الشرعية، بما يعزز جودة الخدمة المقدمة للمرضى ويرفع مستوى الانسجام داخل المشفى العسكري.';
const defaultPlan=()=>[planIntro,...[...PLAN,['المخاطر وطرق معالجتها',RISK.map(r=>r.join(' — '))]].map(([title,lines])=>[title,...lines.map(line=>'• '+line)].join('\n')),planEnd].join('\n\n');
const F={
topic:{t:'تعديل المحور',c:'program',f:[['title','اسم المحور','req'],['body','وصف المحور (اختياري)','area']],get:id=>program(id)||{id,title:defaultAxes[+id.slice(5)][0],body:defaultAxes[+id.slice(5)][1]}},
program:{t:'تعديل خطة العمل',c:'program',f:[['body','نص الخطة','reqarea']],get:id=>program(id)||{id,body:defaultPlan()}},

edit:{t:'تعديل اللقاء',c:'sessions',f:[['title','الموضوع','req'],['status','حالة اللقاء',[['draft','مسودة'],['published','منشور'],['completed','منتهٍ (يفتح التقييم ويُحتسب في تقارير الحضور)']]],['n','ترتيب العرض','number'],['date','التاريخ','date'],['time','الساعة','time'],['place','المكان'],['speaker','المحاضر'],['method','طريقة التنفيذ'],['axis','المحور',axO],['notes','ملاحظات أو عناصر الدرس','area']],get:id=>{const{soon,...s}=sess().find(s=>s.id===id);return soon?{...s,status:'published',place:'قاعة المشفى'}:s}},
addsess:{t:'إضافة لقاء',c:'sessions',f:null,get:()=>({place:'قاعة المشفى',axis:-1,n:Math.max(0,...saved().filter(s=>!s.id.startsWith('topic-lesson-')).map(s=>s.n||0))+1})},
person:{t:'الكوادر',c:'people',f:[['name','الاسم أو الرقم الوظيفي (كل واحد في سطر)','reqarea'],['cat','الفئة',CATS.map((c,i)=>[i,c])]]},
survey:{t:'تقييم اللقاء',c:'surveys',f:[['rating','ما مدى استفادتك من اللقاء؟',[[5,'5 - كبيرة جدًا'],[4,'4 - كبيرة'],[3,'3 - متوسطة'],[2,'2 - قليلة'],[1,'1 - لم أستفد']]],['note','ملاحظة أو اقتراح (اختياري)','area']],get:id=>({sid:id,_new:1,...(api?my.sv[id]:{})})},
ask:{t:'طرح سؤال',c:'questions',f:[['text','السؤال (سيُنشر بعد الإجابة، فتجنّب الأسماء والمعلومات الحسّاسة)','reqarea'],['axis','المحور',axO]],get:()=>({at:Date.now()})},
answer:{t:'الإجابة',c:'questions',f:[['answer','نص الإجابة','reqarea'],['by','اسم المجيب']]},
lib:{t:'مادة في المكتبة',c:'library',f:[['title','العنوان','req'],['type','النوع',TYPES.map((t,i)=>[i,t])],['url','الرابط (يبدأ بـ https://)','url'],['body','النص','area'],['axis','المحور',axO]]},
quiz:{t:'سؤال اختبار',c:'quiz',f:[['text','السؤال','req'],['o0','الخيار الأول','req'],['o1','الخيار الثاني','req'],['o2','الخيار الثالث (اختياري)'],['o3','الخيار الرابع (اختياري)'],['correct','الإجابة الصحيحة',[[0,'الخيار الأول'],[1,'الخيار الثاني'],[2,'الخيار الثالث'],[3,'الخيار الرابع']]],['axis','المحور',axO]]}};
F.addsess.f=F.edit.f;
Object.assign(F,{
checkin:{t:'تسجيل حضوري',f:[['name','اسمك أو رقمك الوظيفي','req'],['code','الرمز المعروض في القاعة','req']],send:async(v,id)=>{const x=await act('checkin',{sid:id,name:v.name,code:v.code});if(x){my.att[id]=true;keepMy();draw()}return x}},
password:{t:'تغيير كلمة المرور',f:[['old','كلمة المرور الحالية','reqpass'],['password','كلمة المرور الجديدة (8 أحرف على الأقل)','reqpass']],send:v=>act('password',v)},
delperson:{t:'حذف هذا الشخص؟',f:[],msg:'يُحذف اسمه وسجل حضوره نهائيًا، ولا يمكن التراجع.',send:(v,id)=>act('delPerson',{id})}});
function open(k,id,vals){
  const d=F[k];let rec=d.get?d.get(id):d.send?{}:D[d.c].find(x=>x.id===id);rec={...rec};const fs=d.f;$('#frm .pri').hidden=false;$('#frm .pri').textContent=d.msg?'تأكيد':'حفظ';$('#cancel').textContent='إلغاء';
  if(k==='quiz'&&rec.opts)rec.opts.forEach((o,i)=>rec['o'+i]=o);
  const fresh=!rec.id;form={k,id,rec};const v={...rec,...vals};
  $('#dt').textContent=d.t;$('#ferr').textContent='';
  $('#flds').innerHTML=(d.msg?`<p>${d.msg}</p>`:'')+fs.map(([n,l,t])=>{if(t===axO)t=axO(v[n]);const x=E(v[n]??''),a=`id="f-${n}" name="${n}"`;return`<label for="f-${n}">${l}</label>`+(Array.isArray(t)?`<select ${a}>${t.map(o=>`<option value="${o[0]}" ${String(v[n])===String(o[0])?'selected':''}>${E(o[1])}</option>`).join('')}</select>`:/area/.test(t)&&!(k==='person'&&!fresh)?`<textarea ${a} ${/req/.test(t)?'required':''}>${x}</textarea>`:(i=>/pass/.test(t)?eye('f-'+n,i):i)(`<input ${a} type="${/date|time|url|number/.test(t)?t:/pass/.test(t)?'password':'text'}" ${/req/.test(t)?'required':''} value="${x}">`))}).join('');
  if(k==='program')$('#f-body').rows=14;
  if(k==='checkin'){
    $('#f-name').autocomplete='off';
    Object.assign($('#f-code'),{inputMode:'numeric',maxLength:6,autocomplete:'off',dir:'ltr'});
  }
  if(k==='password'){
    $('#f-old').autocomplete='current-password';
    $('#f-password').autocomplete='new-password';
  }
  if(k==='ask')$('#f-text').maxLength=2000;
  if(k==='survey')$('#f-note').maxLength=2000;
  $('#dlg').open||$('#dlg').showModal();
}
// قفل تمرير الصفحة ما دام النموذج مفتوحًا (يعمل على iPhone أيضًا)
let lockY=0;const lockOb=new MutationObserver(()=>{const o=$('#dlg').open,st=document.body.style;if(o===(st.position==='fixed'))return;
  if(o){lockY=scrollY;Object.assign(st,{position:'fixed',top:-lockY+'px',insetInline:'0',width:'100%'})}else{Object.assign(st,{position:'',top:'',insetInline:'',width:''});scrollTo(0,lockY)}});
lockOb.observe($('#dlg'),{attributes:true,attributeFilter:['open']});
$('#cancel').onclick=()=>$('#dlg').close();$('#dlg').addEventListener('close',()=>{form=null;$('#flds').innerHTML='';if(api&&me?.must)setTimeout(()=>me?.must&&!$('#dlg').open&&open('password',''),0)});
async function submitting(button,label,task){
  if(button.disabled||button.hasAttribute('aria-busy'))return;
  const text=button.textContent;
  button.disabled=true;button.textContent=label;button.setAttribute('aria-busy','true');
  progress(1);
  try{await task()}finally{
    progress(-1);button.disabled=false;button.textContent=text;button.removeAttribute('aria-busy');
  }
}
$('#dlg').addEventListener('cancel',e=>{if($('#cancel').disabled)e.preventDefault()});
$('#frm').onsubmit=e=>{
  e.preventDefault();
  if(!form)return;
  return submitting($('#frm .pri'),'جارٍ الحفظ…',async()=>{
    $('#cancel').disabled=true;$('#ferr').textContent='';
    try{await submitForm(e.target)}finally{$('#cancel').disabled=false}
  });
};
async function submitForm(target){
  const{k,rec,id:fid}=form,c=F[k].c,v=Object.fromEntries(new FormData(target)),er=t=>$('#ferr').textContent=t;
  for(const n of['axis','cat','type','rating','correct','n'])if(n in v)v[n]=+v[n];
  for(const n in v)if(typeof v[n]==='string'&&k!=='password')v[n]=v[n].trim();
  if(F[k].f.some(f=>/req/.test(f[2])&&!v[f[0]]))return er('املأ الحقول المطلوبة.');
  if(k==='checkin'){
    v.code=v.code.replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15));
    if(!/^[0-9]{6}$/.test(v.code))return er('أدخل رمز الحضور المكوّن من ستة أرقام.');
  }
  if(F[k].send){const x=await F[k].send(v,fid);if(!x)return er($('#note').textContent);$('#dlg').close();return toast(k==='checkin'?'تم تسجيل حضورك':'تم')}
  if(c==='sessions'&&(!Number.isInteger(v.n)||v.n<0||v.n>9999))return er('أدخل ترتيبًا صحيحًا من 0 إلى 9999.');
  if(api&&k==='person'&&!rec.id){const codes=v.name.split('\n').map(x=>x.trim()).filter(Boolean);if(codes.length>300)return er(ERR.too_many_codes);const x=await act('addPeople',{codes,cat:v.cat});if(!x)return er($('#note').textContent);$('#dlg').close();return toast('أُضيف '+x.added+(x.skipped?'، وكان '+x.skipped+' موجودًا سابقًا':''))}
  if(v.url){
    try{
      const link=new URL(v.url);
      if(link.protocol!=='https:'||link.username||link.password)throw Error();
      v.url=link.href;
    }catch{return er('أدخل رابطًا آمنًا وصحيحًا يبدأ بـ https:// ولا يتضمّن بيانات دخول.')}
  }
  if(k==='lib'&&!v.url&&!v.body)return er('أدخل نص المادة أو رابطها.');
  if(k==='quiz'){const o=[v.o0,v.o1,v.o2,v.o3];if(o[3]&&!o[2])return er('املأ الخيار الثالث قبل الرابع.');if(!o[v.correct])return er('الإجابة الصحيحة تشير إلى خيار فارغ.');v.opts=o.filter(Boolean);for(let i=0;i<4;i++){delete v['o'+i];delete rec['o'+i]}}
  delete rec._new;let ok=true;
  if(k==='person'&&!rec.id){const seen=new Set(D.people.map(p=>p.name));for(const n of v.name.split('\n').map(s=>s.trim()).filter(Boolean))if(!seen.has(n)){seen.add(n);ok=await save(c,uid(),{name:n,cat:v.cat});if(!ok)break}}
  else{const id=rec.id||uid();ok=await save(c,id,{...rec,...v});if(ok&&k==='addsess')sel=id}
  if(ok){$('#dlg').close();draw();toast(api&&k==='ask'&&!can?'وصل سؤالك، ويظهر بعد الإجابة عنه':'تم الحفظ')}else er($('#note').textContent);
};
async function copy(t){try{await navigator.clipboard.writeText(t);toast('تم النسخ')}catch{toast('تعذّر النسخ من هذا المتصفح')}}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-act]');if(!b)return;const{act:a0,id}=b.dataset;
  if(Object.hasOwn(F,a0))return open(a0,id);
  if(a0==='eye'){const i=document.getElementById(id),on=i.type==='password';i.type=on?'text':'password';b.textContent=on?'إخفاء':'إظهار';b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',on?'إخفاء كلمة المرور':'إظهار كلمة المرور');return}
  if(a0==='retry'){b.disabled=true;try{await boot()}finally{b.disabled=false}return}
  if(a0==='logout'){call('logout').catch(()=>{});return signOut()}
  if(a0==='opencheck'||a0==='closecheck')return submitting(b,'جارٍ التحديث…',()=>act('open',{sid:id,on:a0==='opencheck'}))
  if(a0==='go'){const S=sess(),n=S[S.findIndex(s=>s.id===sel)+ +id];if(n){sel=n.id;draw()}return}
  if(a0==='pick'){
    if(b.disabled||id in pick)return;
    const answer=+b.dataset.i,revision=D.quiz.find(q=>q.id===id)?.revision||'';
    if(api&&!can){
      b.closest('li').querySelectorAll('button').forEach(x=>x.disabled=true);
      progress(1);
      try{await call('answer',{qid:id,pick:answer,dev:my.dev,revision})}
      catch(e){
        if(e.code==='quiz_changed')await load().catch(()=>{});
        draw();return toast(why(e))
      }finally{progress(-1)}
    }
    if(!D.quiz.some(q=>q.id===id&&(q.revision||'')===revision))return toast(ERR.quiz_changed);
    pick[id]=answer;my.revisions[id]=revision;my.quiz=pick;keepMy();draw()
  }
  if(a0==='reset'){pick={};my.revisions={};my.quiz=pick;keepMy();draw()}
  if(a0==='del'){if(b.disabled)return;const[c,i]=id.split('/');if(confirm(c==='sessions'?'حذف اللقاء وسجل الحضور والتقييمات المرتبطة به نهائيًا؟':'تأكيد الحذف النهائي؟')){b.disabled=true;try{await remove(c,i)}finally{b.disabled=false}}}
  if(a0==='weekly'){if(b.disabled)return;b.disabled=true;try{let last=null;for(const s of saved()){if(s.date){last=s.date;continue}const d=loc(last);d.setDate(d.getDate()+7);last=[d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-');if(!await save('sessions',s.id,{...s,date:last}))break}}finally{b.disabled=false}}
  if(a0==='invite')copy(invitation(sess().find(x=>x.id===id)));
  if(a0==='share'){const x=D.library.find(x=>x.id===id);copy([x.title,x.body,x.url].filter(Boolean).join('\n\n'))}
  if(a0==='report')copy('تقرير الحضور\n'+sess().filter(heldSession).map(s=>`\n${s.title} (${fmt(s.date)}): ${nAtt(s.id)} من ${D.people.length}\n`+D.people.filter(p=>att(s.id,p.id)).map(p=>'- '+p.name).join('\n')).join('\n'));
});
$('#schedule').onchange=e=>{sel=e.target.value;draw()};
document.addEventListener('change',async e=>{const t=e.target;if(!t.dataset.att)return;const{att:pid,sid}=t.dataset,on=t.checked;t.disabled=true;if(!await save('attendance',sid+'_'+pid,on?{sid,pid,at:Date.now()}:null))draw();else t.disabled=false});
document.addEventListener('input',e=>{
  if(e.target.id==='filter'){
    const q=e.target.value.trim().toLocaleLowerCase();
    let count=0;
    for(const list of document.querySelectorAll('#view .list')){
      for(const item of list.children)item.hidden=!item.textContent.toLocaleLowerCase().includes(q);
      const n=list.querySelectorAll('li:not([hidden])').length;count+=n;
      if(list.previousElementSibling?.tagName==='H3')list.previousElementSibling.hidden=!n;
    }
    $('#noResults').hidden=!!count;
  }
  if(e.target.id==='find'){find=e.target.value;draw()}});
document.addEventListener('submit',e=>{
  if(e.target.id!=='gate')return;
  e.preventDefault();
  const fields=Object.fromEntries(new FormData(e.target));
  submitting(e.target.querySelector('.pri'),'جارٍ تسجيل الدخول…',async()=>{
    $('#gerr').textContent='';
    try{
      const x=await call('login',fields);
      last=Date.now();
      try{sessionStorage.setItem('durus-last',last)}catch{}
      setToken(x.token);bye='';calm();sel='';
      await load();scrollTo(0,0);
    }catch(error){const g=$('#gerr');if(g)g.textContent=why(error)}
  });
});
addEventListener('hashchange',async()=>{
  find='';
  if(location.hash.startsWith('#sessions'))sel='';
  if(bye&&!location.hash.startsWith('#admin')){bye='';calm()}
  draw();
  $('#view').focus({preventScroll:true});
  scrollTo(0,0);
  if(!ready||!api||gate||!navigator.onLine||pending||$('#dlg').open)return;
  const route=location.hash;
  progress(1);
  try{
    await load();
    if(route===location.hash&&route.startsWith('#sessions/')&&route.slice(10)!==sel&&sess().some(s=>s.id===route.slice(10))){
      sel=route.slice(10);draw();
    }
    calm();
  }catch(e){if(e.code!=='signed_out')note(why(e))}
  finally{progress(-1)}
});
boot();
}
