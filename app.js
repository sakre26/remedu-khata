// RemEdu খরচের খাতা — Supabase + Vercel সংস্করণ
{
const CATS=[["DEV","ডিভাইস ও ইকুইপমেন্ট","পিসি, মনিটর, ক্যামেরা, ক্যাবল, লাইট, চার্জার"],["HOM","বাসা সেটআপ ও আসবাব","চেয়ার, ফ্যান, তোষক, রেনোভেশন"],["RNT","বাসা ভাড়া ও বিদ্যুৎ","মাসিক ভাড়া, কারেন্ট বিল"],["NET","ইন্টারনেট / ওয়াইফাই","ওয়াইফাই বিল ও সেটআপ"],["SUB","সাবস্ক্রিপশন","Claude, ChatGPT, CapCut, NotebookLM"],["MKT","মার্কেটিং ও বুস্ট","ফেসবুক বুস্ট, Meta অ্যাড"],["SRV","সার্ভিস / পারিশ্রমিক","ভিডিও এডিট, ডিজাইন"],["PRT","প্রশ্ন, প্রিন্ট ও কনটেন্ট","প্রশ্ন তোলা, লিফলেট"],["OTH","অন্যান্য","অন্য কিছু"]];
const CN=Object.fromEntries(CATS.map(c=>[c[0],c[1]]));
const nf=new Intl.NumberFormat('bn-BD',{maximumFractionDigits:2});
const tk=n=>'৳'+nf.format(Math.round((+n||0)*100)/100);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const monL=k=>{const[y,m]=k.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('bn-BD',{month:'long',year:'numeric'})};
const mk=s=>String(s||'').slice(0,7);
const safeUrl=u=>/^https:\/\//i.test(u||'')?u:'';

const cfg=window.REMEDU_CONFIG||{};
if(!cfg.SUPABASE_URL||cfg.SUPABASE_URL.includes('YOUR-')){document.body.innerHTML='<p style="padding:30px;font-family:sans-serif">config.js-এ Supabase URL আর anon key বসান (README দেখুন)।</p>';throw new Error('config missing')}
const sb=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);

let EX=[],BA=[],MEM=["সাকিব","সাবিত","রোহান","মুন্না"],chan=null;
let st={kind:'shared',cat:'RNT',who:[...MEM],editing:null,rcPath:'',rcName:''};

const fromRow=r=>({id:r.id,date:r.date,cat:r.cat,desc:r.descr,amount:+r.amount,batch:r.batch,split:r.split||[],paidBy:r.paid_by||'',note:r.note||'',receiptLink:r.receipt_link||'',receiptPath:r.receipt_path||'',receiptName:r.receipt_name||'',code:r.code,createdAt:r.created_at});
const toRow=d=>({date:d.date,cat:d.cat,descr:d.desc,amount:d.amount,batch:d.batch,split:d.split,paid_by:d.paidBy,note:d.note,receipt_link:d.receiptLink,receipt_path:d.receiptPath,receipt_name:d.receiptName,code:d.code,updated_at:new Date().toISOString()});

function toast(t,undo){$('toastT').textContent=t;const b=$('toastB');b.hidden=!undo;b.onclick=()=>{undo();$('toast').hidden=true};$('toast').hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').hidden=true,undo?7000:3000)}
function setStatus(t){$('status').textContent=t||''}

/* ---------- auth ---------- */
$('loginForm').onsubmit=async e=>{e.preventDefault();$('lBtn').disabled=true;$('lMsg').textContent='';
 const{error}=await sb.auth.signInWithPassword({email:$('lEmail').value.trim(),password:$('lPass').value});
 $('lBtn').disabled=false;if(error)$('lMsg').textContent='লগইন হয়নি — ইমেইল/পাসওয়ার্ড আবার দেখুন।'};
$('logout').onclick=()=>sb.auth.signOut();
sb.auth.onAuthStateChange((_ev,session)=>{const on=!!session;$('login').hidden=on;$('app').hidden=!on;setTimeout(()=>on?start():stop(),0)});

/* ---------- data ---------- */
async function load(){
 const[e,b,s]=await Promise.all([sb.from('expenses').select('*'),sb.from('batches').select('*'),sb.from('settings').select('*').eq('id',1).maybeSingle()]);
 if(e.error||b.error){setStatus('ডেটা লোড করা যায়নি — ইন্টারনেট দেখুন বা পেজ রিফ্রেশ করুন।');return}
 EX=e.data.map(fromRow);BA=b.data.map(x=>({...x,n:+x.n}));
 if(s.data&&Array.isArray(s.data.members)&&s.data.members.length){MEM=s.data.members;if(!st.editing)st.who=st.kind==='shared'?[...MEM]:[MEM[0]]}
 setStatus('');paintAll();
}
let started=false;
function start(){if(started)return;started=true;setStatus('ডেটা লোড হচ্ছে…');load();
 chan=sb.channel('khata').on('postgres_changes',{event:'*',schema:'public'},()=>{clearTimeout(start.t);start.t=setTimeout(load,300)}).subscribe()}
function stop(){started=false;if(chan){sb.removeChannel(chan);chan=null}}

/* ---------- views ---------- */
function route(){const v=(location.hash||'#add').slice(1);const ok=['add','ledger','members','summary'].includes(v)?v:'add';document.querySelectorAll('.view').forEach(e=>e.classList.toggle('on',e.id==='v-'+ok));document.querySelectorAll('#tabs a').forEach(a=>a.classList.toggle('on',a.dataset.v===ok))}
addEventListener('hashchange',route);route();

/* ---------- helpers ---------- */
const perHead=e=>{const w=e.split&&e.split.length?e.split:MEM;return(+e.amount||0)/w.length};
const shareOf=(e,m)=>{const w=e.split&&e.split.length?e.split:MEM;return w.includes(m)?(+e.amount||0)/w.length:0};
const batchStatus=n=>(BA.find(b=>b.n===n)||{}).status||'open';
function openBatch(){const open=[...new Set([...BA.filter(b=>b.status!=='settled').map(b=>b.n),...EX.map(e=>+e.batch).filter(n=>batchStatus(n)!=='settled')])].sort((a,b)=>a-b);if(open.length)return open[0];return Math.max(0,...BA.map(b=>b.n),...EX.map(e=>+e.batch||0))+1}
function genCode(cat,date,skipId){const ym=String(date).slice(2,4)+String(date).slice(5,7),pre=cat+'-'+ym+'-';let mx=0;EX.forEach(e=>{if(e.id!==skipId&&String(e.code||'').startsWith(pre))mx=Math.max(mx,parseInt(e.code.slice(pre.length))||0)});return pre+String(mx+1).padStart(2,'0')}
async function openReceipt(path){const w=window.open('about:blank','_blank');const{data,error}=await sb.storage.from('receipts').createSignedUrl(path,3600);if(error||!data){if(w)w.close();toast('রিসিট খোলা যায়নি');return}if(w)w.location=data.signedUrl;else location.href=data.signedUrl}

/* ---------- form ---------- */
$('fCat').innerHTML=CATS.map(c=>`<button type="button" class="chip" data-c="${c[0]}">${esc(c[1])}</button>`).join('');
$('fCat').onclick=e=>{const b=e.target.closest('.chip');if(!b)return;st.cat=b.dataset.c;paintForm()};
$('kind').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.kind=b.dataset.k;st.who=st.kind==='shared'?[...MEM]:[st.who[0]||MEM[0]];paintForm()};
$('fWho').onclick=e=>{const b=e.target.closest('.chip');if(!b)return;const m=b.dataset.m;if(st.kind==='personal')st.who=[m];else st.who=st.who.includes(m)?st.who.filter(x=>x!==m):[...st.who,m];paintForm()};
['fAmt','fDate','fBatch'].forEach(id=>$(id).addEventListener('input',paintForm));
function paintForm(){
 document.querySelectorAll('#kind button').forEach(b=>b.classList.toggle('on',b.dataset.k===st.kind));
 document.querySelectorAll('#fCat .chip').forEach(b=>b.classList.toggle('on',b.dataset.c===st.cat));
 $('whoL').textContent=st.kind==='shared'?'কার কার মধ্যে ভাগ':'কার নিজের খরচ';
 $('fWho').innerHTML=MEM.map(m=>`<button type="button" class="chip${st.who.includes(m)?' on':''}" data-m="${esc(m)}">${esc(m)}</button>`).join('');
 const amt=+$('fAmt').value||0,n=st.who.length||1,d=$('fDate').value||today(),ed=st.editing;
 $('pCode').textContent=ed&&ed.cat===st.cat&&mk(ed.date)===mk(d)?ed.code:genCode(st.cat,d,ed&&ed.id);
 $('pShareL').textContent=st.kind==='shared'?`প্রতিজনের ভাগ (${nf.format(n)} জন)`:`${st.who[0]||''}-এর খরচ`;
 $('pShare').textContent=tk(amt/n);
}
function fillSelects(){
 const cur=$('fPaid').value;
 $('fPaid').innerHTML=MEM.map(m=>`<option>${esc(m)}</option>`).join('')+'<option value="">যৌথ ফান্ড / জানা নেই</option>';
 if([...$('fPaid').options].some(o=>o.value===cur))$('fPaid').value=cur;
 const ob=openBatch(),nums=[...new Set([...BA.map(b=>b.n),ob])].sort((a,b)=>a-b),cb=$('fBatch').value;
 $('fBatch').innerHTML=nums.map(n=>`<option value="${n}">হিসাব ${nf.format(n)}${batchStatus(n)==='settled'?' (সম্পন্ন)':n===ob?' (চলতি)':''}</option>`).join('');
 $('fBatch').value=cb&&nums.includes(+cb)?cb:String(ob);
 $('descList').innerHTML=[...new Set(EX.map(e=>e.desc))].slice(0,80).map(d=>`<option value="${esc(d)}">`).join('');
}
function resetForm(){st.editing=null;st.kind='shared';st.who=[...MEM];st.rcPath=st.rcName='';$('fAmt').value='';$('fDesc').value='';$('fNote').value='';$('fLink').value='';$('fDate').value=today();$('rcInfo').textContent='';$('formTitle').textContent='নতুন খরচ লিখুন';$('cancel').hidden=$('del').hidden=true;$('save').textContent='সেভ করুন';fillSelects();$('fBatch').value=String(openBatch());paintForm()}
function editEntry(e){st.editing=e;st.cat=e.cat;st.who=(e.split&&e.split.length?e.split:[...MEM]).slice();st.kind=st.who.length===1&&MEM.length>1?'personal':'shared';st.rcPath=e.receiptPath;st.rcName=e.receiptName;
 $('fAmt').value=e.amount;$('fDesc').value=e.desc||'';$('fNote').value=e.note||'';$('fLink').value=e.receiptLink||'';$('fDate').value=e.date;fillSelects();$('fBatch').value=String(e.batch);$('fPaid').value=e.paidBy||'';
 $('rcInfo').textContent=st.rcName?'সংযুক্ত: '+st.rcName:'';$('formTitle').textContent='এডিট: '+(e.code||'');$('cancel').hidden=$('del').hidden=false;$('save').textContent='আপডেট করুন';paintForm();location.hash='#add';scrollTo(0,0)}
$('cancel').onclick=resetForm;
$('fFile').onchange=async ev=>{const f=ev.target.files[0];if(!f)return;
 if(f.size>10*1024*1024){toast('ফাইল ১০ MB-এর কম হতে হবে');ev.target.value='';return}
 $('rcInfo').textContent='আপলোড হচ্ছে… '+f.name;
 const path=today().slice(0,7)+'/'+Date.now()+'-'+f.name.replace(/[^\w.\-]+/g,'_');
 const{error}=await sb.storage.from('receipts').upload(path,f,{contentType:f.type});
 if(error)$('rcInfo').textContent='আপলোড হয়নি — আবার চেষ্টা করুন বা লিংক দিন';else{st.rcPath=path;st.rcName=f.name;$('rcInfo').textContent='✓ সংযুক্ত: '+f.name}
 ev.target.value=''};
$('save').onclick=async()=>{
 const amount=+$('fAmt').value,desc=$('fDesc').value.trim(),date=$('fDate').value||today(),link=$('fLink').value.trim();
 if(!(amount>0)){toast('টাকার পরিমাণ লিখুন');$('fAmt').focus();return}
 if(!desc){toast('কী বাবদ খরচ তা লিখুন');$('fDesc').focus();return}
 if(!st.who.length){toast('অন্তত একজন সদস্য বাছাই করুন');return}
 if(link&&!/^https:\/\//i.test(link)){toast('লিংক https:// দিয়ে শুরু হতে হবে');return}
 const batch=+$('fBatch').value||openBatch(),ed=st.editing;
 const code=ed&&ed.cat===st.cat&&mk(ed.date)===mk(date)?ed.code:genCode(st.cat,date,ed&&ed.id);
 const row=toRow({date,cat:st.cat,desc,amount,batch,split:st.who.slice(),paidBy:$('fPaid').value,note:$('fNote').value.trim(),receiptLink:link,receiptPath:st.rcPath,receiptName:st.rcName,code});
 $('save').disabled=true;
 if(!BA.some(b=>b.n===batch))await sb.from('batches').upsert({n:batch,label:'',status:'open'});
 const{error}=ed?await sb.from('expenses').update(row).eq('id',ed.id):await sb.from('expenses').insert(row);
 $('save').disabled=false;
 if(error){toast('সেভ হয়নি — আবার চেষ্টা করুন');return}
 toast((ed?'আপডেট হয়েছে: ':'সেভ হয়েছে: ')+code);resetForm();load()};
$('del').onclick=async()=>{const e=st.editing;if(!e)return;
 const{data:raw}=await sb.from('expenses').select('*').eq('id',e.id).maybeSingle();
 const{error}=await sb.from('expenses').delete().eq('id',e.id);
 if(error){toast('মোছা যায়নি');return}
 resetForm();location.hash='#ledger';load();
 toast('মুছে ফেলা হয়েছে: '+(e.code||''),raw?async()=>{await sb.from('expenses').insert(raw);load()}:null)};

/* ---------- ledger ---------- */
function fillFilters(){const qb=$('qBatch').value,qc=$('qCat').value;
 $('qBatch').innerHTML='<option value="">সব হিসাব</option>'+[...new Set(EX.map(e=>+e.batch))].sort((a,b)=>a-b).map(n=>`<option value="${n}">হিসাব ${nf.format(n)}</option>`).join('');
 $('qCat').innerHTML='<option value="">সব ক্যাটাগরি</option>'+CATS.map(c=>`<option value="${c[0]}">${esc(c[1])}</option>`).join('');
 $('qBatch').value=qb;$('qCat').value=qc}
['q','qBatch','qCat'].forEach(id=>$(id).addEventListener('input',paintLedger));
function filtered(){const q=$('q').value.trim().toLowerCase(),b=$('qBatch').value,c=$('qCat').value;
 return EX.filter(e=>(!b||String(e.batch)===b)&&(!c||e.cat===c)&&(!q||[e.desc,e.code,e.note,e.paidBy,CN[e.cat]].join(' ').toLowerCase().includes(q))).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.code||'').localeCompare(a.code||''))}
function paintLedger(){const L=filtered();if(!L.length){$('ledger').innerHTML=`<div class="empty">${EX.length?'কিছু পাওয়া যায়নি':'এখনো কোনো খরচ নেই — ‘নতুন খরচ’ থেকে লিখুন'}</div>`;return}
 const g={};L.forEach(e=>{(g[mk(e.date)]=g[mk(e.date)]||[]).push(e)});
 $('ledger').innerHTML=Object.keys(g).map(k=>`<div class="mon"><span>${esc(monL(k))}</span><span class="money">${tk(g[k].reduce((s,e)=>s+(+e.amount||0),0))}</span></div>`+g[k].map(e=>{const w=e.split&&e.split.length?e.split:MEM,lk=safeUrl(e.receiptLink);
  const rc=e.receiptPath?`<a href="#" data-rp="${esc(e.receiptPath)}">রিসিট দেখুন</a>`:lk?`<a href="${esc(lk)}" target="_blank" rel="noopener" data-ext="1">রিসিট দেখুন</a>`:'';
  return `<button class="ln" data-id="${esc(e.id)}"><span class="c">${esc(e.code)}</span><span class="d">${esc(e.desc)}</span><span class="a money">${tk(e.amount)}</span><span class="m"><span>${esc(CN[e.cat]||e.cat)}</span><span>হিসাব ${nf.format(+e.batch||0)}</span><span>${w.length===1?esc(w[0])+'-এর নিজের':'প্রতিজন '+tk(perHead(e))}</span>${e.paidBy?`<span>দিয়েছে: ${esc(e.paidBy)}</span>`:''}${rc}${e.note?`<span>${esc(e.note)}</span>`:''}</span></button>`}).join('')).join('')}
$('ledger').onclick=e=>{const a=e.target.closest('a');if(a){e.stopPropagation();if(a.dataset.rp){e.preventDefault();openReceipt(a.dataset.rp)}return}
 const b=e.target.closest('.ln');if(!b)return;const x=EX.find(y=>y.id===b.dataset.id);if(x)editEntry(x)};
$('dlCsv').onclick=()=>{const rows=[['কোড','তারিখ','ক্যাটাগরি','বিবরণ','টাকা','হিসাব','ভাগ','দিয়েছে','নোট','রিসিট লিংক']].concat(filtered().map(e=>[e.code,e.date,CN[e.cat]||e.cat,e.desc,e.amount,e.batch,(e.split||MEM).join(' + '),e.paidBy,e.note,e.receiptLink]));
 const csv='﻿'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='remedu-khoroch-'+today()+'.csv';document.body.appendChild(a);a.click();a.remove()};

/* ---------- members ---------- */
function paintMembers(){
 const open=EX.filter(e=>batchStatus(+e.batch)!=='settled');
 const rows=MEM.map(m=>{const paid=open.filter(e=>e.paidBy===m).reduce((s,e)=>s+(+e.amount||0),0),share=open.reduce((s,e)=>s+shareOf(e,m),0);return{m,paid,share,bal:paid-share}});
 const unk=open.filter(e=>!e.paidBy).reduce((s,e)=>s+(+e.amount||0),0);
 $('balBody').innerHTML=rows.map(r=>`<tr><td><b>${esc(r.m)}</b></td><td class="n money">${tk(r.paid)}</td><td class="n money">${tk(r.share)}</td><td class="n"><span class="bal ${Math.abs(r.bal)<1?'':r.bal>0?'pos':'neg'}">${Math.abs(r.bal)<1?'✓ মিটে গেছে':r.bal>0?'পাবে '+tk(r.bal):'দেবে '+tk(-r.bal)}</span></td></tr>`).join('');
 const cr=rows.filter(r=>r.bal>=1).map(r=>({...r})).sort((a,b)=>b.bal-a.bal),dr=rows.filter(r=>r.bal<=-1).map(r=>({...r,bal:-r.bal})).sort((a,b)=>b.bal-a.bal),out=[];
 let i=0,j=0;while(i<dr.length&&j<cr.length){const x=Math.min(dr[i].bal,cr[j].bal);out.push(`${esc(dr[i].m)} → ${esc(cr[j].m)}: <span class="money">${tk(x)}</span>`);dr[i].bal-=x;cr[j].bal-=x;if(dr[i].bal<1)i++;if(cr[j].bal<1)j++}
 $('settle').innerHTML=(out.length?out.map(s=>`<li>${s}</li>`).join(''):`<li>${open.length?'কারো কাছে কারো পাওনা নেই':'সব হিসাব ক্লিয়ার ✓ — নতুন খরচ লিখলে এখানে দেখাবে'}</li>`)+(unk?`<li style="font-weight:500">যৌথ ফান্ড / অজানা থেকে দেওয়া: <span class="money">${tk(unk)}</span> — এটা কারো ‘দিয়েছে’-তে ধরা হয়নি</li>`:'');
 const ns=[...new Set([...BA.map(b=>b.n),...EX.map(e=>+e.batch)])].sort((a,b)=>b-a);
 $('batchBody').innerHTML=ns.map(n=>{const L=EX.filter(e=>+e.batch===n),tot=L.reduce((s,e)=>s+(+e.amount||0),0),ph=L.reduce((s,e)=>s+perHead(e),0),ds=L.map(e=>e.date).sort(),b=BA.find(x=>x.n===n)||{},s=b.status==='settled';
  const per=b.label||(ds.length?(mk(ds[0])===mk(ds[ds.length-1])?monL(mk(ds[0])):monL(mk(ds[0]))+' – '+monL(mk(ds[ds.length-1]))):'—');
  return `<tr><td><b>হিসাব ${nf.format(n)}</b></td><td>${esc(per)}</td><td class="n money">${tk(tot)}</td><td class="n money">${tk(ph)}</td><td><span class="pill ${s?'ok':'open'}">${s?'সম্পন্ন':'চলতি'}</span></td><td><button class="chip" data-b="${n}" data-s="${s?'open':'settled'}">${s?'আবার খুলুন':'সম্পন্ন করুন'}</button></td></tr>`}).join('')||'<tr><td colspan="6" class="empty">কোনো হিসাব নেই</td></tr>';
 $('memList').innerHTML=MEM.map((m,i)=>`<span class="chip on">${esc(m)}${MEM.length>1?`<button data-i="${i}" aria-label="সরান">×</button>`:''}</span>`).join('');
}
$('batchBody').onclick=async e=>{const b=e.target.closest('button[data-b]');if(!b)return;const n=+b.dataset.b,old=BA.find(x=>x.n===n);
 const{error}=await sb.from('batches').upsert({n,label:(old&&old.label)||'',status:b.dataset.s});
 if(error){toast('বদলানো যায়নি');return}toast(b.dataset.s==='settled'?'হিসাব '+nf.format(n)+' সম্পন্ন ✓':'হিসাব আবার খোলা হলো');load()};
async function saveMem(list){const{error}=await sb.from('settings').upsert({id:1,members:list});if(error)toast('সেভ হয়নি');else load()}
$('memList').onclick=e=>{const b=e.target.closest('button[data-i]');if(b)saveMem(MEM.filter((_,i)=>i!==+b.dataset.i))};
$('addMem').onclick=()=>{const v=$('newMem').value.trim();if(!v)return;if(MEM.includes(v)){toast('এই নাম আগেই আছে');return}saveMem([...MEM,v]);$('newMem').value=''};

/* ---------- summary ---------- */
function bars(list){const mx=Math.max(1,...list.map(x=>x[1]));return list.map(([l,v])=>`<div class="bar"><span>${esc(l)}</span><span class="tr"><i style="width:${(v/mx*100).toFixed(1)}%"></i></span><span class="v money">${tk(v)}</span></div>`).join('')}
function paintSummary(){
 const c=CATS.map(x=>[x[1],EX.filter(e=>e.cat===x[0]).reduce((s,e)=>s+(+e.amount||0),0)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
 $('catBars').innerHTML=c.length?bars(c):'<div class="empty">এখনো ডেটা নেই</div>';
 const ms=[...new Set(EX.map(e=>mk(e.date)))].sort().slice(-12);
 $('monBars').innerHTML=ms.length?bars(ms.map(k=>[monL(k),EX.filter(e=>mk(e.date)===k).reduce((s,e)=>s+(+e.amount||0),0)])):'<div class="empty">এখনো ডেটা নেই</div>';
}
$('codeBody').innerHTML=CATS.map(c=>`<tr><td><b style="color:var(--blue)">${c[0]}</b></td><td>${esc(c[1])}</td><td>${esc(c[2])}</td></tr>`).join('');

function paintAll(){
 const tot=EX.reduce((s,e)=>s+(+e.amount||0),0),ob=openBatch(),oe=EX.filter(e=>+e.batch===ob),now=today().slice(0,7);
 $('kTotal').textContent=tk(tot);$('kOpenL').textContent='চলতি হিসাব ('+nf.format(ob)+')';$('kOpen').textContent=tk(oe.reduce((s,e)=>s+(+e.amount||0),0));
 $('kShare').textContent=tk(oe.reduce((s,e)=>s+perHead(e),0));$('kMonth').textContent=tk(EX.filter(e=>mk(e.date)===now).reduce((s,e)=>s+(+e.amount||0),0));
 fillSelects();fillFilters();paintForm();paintLedger();paintMembers();paintSummary();
}
$('fDate').value=today();paintAll();
}
