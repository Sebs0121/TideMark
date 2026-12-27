import config from './config.js';
const V='https://www.gstatic.com/firebasejs/10.12.2/firebase-';
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const get_=k=>localStorage.getItem(k),put=(k,v)=>v?localStorage.setItem(k,v):localStorage.removeItem(k);
let F,auth,db,user=null,shared=null,msgs=[],note='',draft='',stops=[],timer;
const redraw=()=>{if(tab!=='Partner')return;const typing=document.activeElement?.id==='say';window.redraw();if(typing){const i=document.getElementById('say');i?.focus();i?.setSelectionRange(i.value.length,i.value.length);}};
const owner=()=>get_('tm-owner')||(get_('tm-share')&&user?.uid);
const doc_=(...p)=>F.doc(db,...p);

function snapshot(){
  const days={};
  for(const [k,v] of Object.entries(S.days)){const {note,...rest}=v;days[k]=rest;}
  return {days,cycle:S.cycle,len:S.len,preg:S.preg};
}
function push(){
  if(!user||!get_('tm-share'))return;
  clearTimeout(timer);
  timer=setTimeout(()=>F.setDoc(doc_('shares',user.uid),snapshot()).catch(fail),800);
}
window.onsave=push;
function fail(e){note='That didn’t work: '+(e.code||e.message);redraw();}

function listen(){
  stops.forEach(f=>f());stops=[];shared=null;msgs=[];
  const o=user&&owner();if(!o)return redraw();
  if(get_('tm-owner'))stops.push(F.onSnapshot(doc_('shares',o),d=>{shared=d.data()||null;redraw();},fail));
  const q=F.query(F.collection(db,'shares',o,'messages'),F.orderBy('at','desc'),F.limit(30));
  stops.push(F.onSnapshot(q,x=>{msgs=x.docs.map(d=>d.data()).reverse();redraw();},fail));
}
function partnerData(){
  const mine=S;S={days:{},cycle:28,len:5,preg:false,...shared};
  try{
    const m=model(),e=S.days[iso(today)]||{};
    const head=m.last===null?'No periods logged yet':S.preg?`${Math.floor((today-m.last)/7)} weeks pregnant`:`Cycle day ${today-m.last+1}, next period around ${nice(m.next)}`;
    const line=(d,x)=>`<div><b>${nice(num(d))}</b> ${esc([FLOW[x.flow<0?0:x.flow]&&x.flow?FLOW[x.flow<0?0:x.flow]+' flow':'',...(x.sym||[]).filter(y=>SYM.includes(y))].filter(Boolean).join(', '))}</div>`;
    const week=[0,1,2,3,4,5,6].map(i=>today+i).map(n=>`<button data-p="none" class="${kind(n,m)}">${new Date(n*864e5).getUTCDate()}</button>`).join('');
    return `<div class="card"><h2 style="margin-top:0">${head}</h2><div class="cal">${week}</div></div><div class="card">${Object.keys(S.days).sort().reverse().slice(0,10).map(d=>line(d,S.days[d])).join('')||'Nothing logged yet.'}</div>`;
  }finally{S=mine;}
}
const STICKERS=['💜','🤗','🍫','🍵','🌸','😘'];
function chat(){
  return `<h2>Messages</h2><div class="card">${msgs.map(x=>`<p style="text-align:${x.from===user.uid?'right':'left'}">${esc(x.text)}</p>`).join('')||'No messages yet.'}</div>
  <div class="row">${STICKERS.map(t=>`<button data-p="sticker" data-text="${t}" aria-label="Send ${t}">${t}</button>`).join('')}</div>
  <p class="row"><input id="say" maxlength="500" placeholder="Write a message" value="${esc(draft)}"><button data-p="send">Send</button></p>`;
}
views.Partner=()=>{
  const h='<h1>Partner</h1>';
  if(!config.apiKey)return h+'<p>Partner linking isn’t set up yet. Add your Firebase settings to config.js.</p>';
  if(!F)return h+'<p>Connecting needs the internet.</p>';
  const msg=`<p class="mute">${esc(note)}</p>`;
  if(!user)return h+`<p>Sign in only if you want to connect with a partner.</p><div class="row"><input id="em" type="email" placeholder="Email"><input id="pw" type="password" placeholder="Password"><button type="button" data-eye="pw">Show</button></div><p class="row"><button data-p="in">Sign in</button><button data-p="up">Create account</button></p>`+msg;
  const out='<p class="row"><button data-p="stop">Disconnect partner</button><button data-p="out">Sign out</button></p>';
  if(get_('tm-owner'))return h+(shared?partnerData():'<p>Waiting for shared information.</p>')+chat()+out+msg;
  if(get_('tm-share'))return h+`<div class="card">Invite code: <b>${esc(get_('tm-share'))}</b><br><span class="mute">Give it only to your partner. They can view and message, not edit.</span></div>`+chat()+out+msg;
  return h+`<h2>I’m tracking my cycle</h2><p class="mute">Sharing uploads your logs, including sex and test entries, to your Firebase database. Notes and PIN stay on this phone.</p><button data-p="share">Create invite code</button><h2>I’m the partner</h2><div class="row"><input id="code" placeholder="Invite code"><button data-p="join">Connect</button></div><p><button data-p="out">Sign out</button></p>`+msg;
};
const val=id=>document.getElementById(id)?.value.trim()||'';
async function send(text){if(text)await F.addDoc(F.collection(db,'shares',owner(),'messages'),{from:user.uid,text,at:Date.now()});}
document.addEventListener('input',e=>{if(e.target.id==='say')draft=e.target.value;});
document.addEventListener('click',async e=>{
  const b=e.target.closest('button[data-p]');if(!b||!user&&!['in','up'].includes(b.dataset.p))return;
  const a=b.dataset.p;note='';
  try{
    if(a==='in')await F.signInWithEmailAndPassword(auth,val('em'),val('pw'));
    if(a==='up')await F.createUserWithEmailAndPassword(auth,val('em'),val('pw'));
    if(a==='share'){
      const code=[...crypto.getRandomValues(new Uint8Array(6))].map(x=>x.toString(16).padStart(2,'0')).join('');
      await F.setDoc(doc_('invites',code),{owner:user.uid});
      await F.setDoc(doc_('shares',user.uid),snapshot());
      put('tm-share',code);listen();
    }
    if(a==='join'){
      const code=val('code').toLowerCase();
      const i=code&&await F.getDoc(doc_('invites',code));
      if(!i||!i.exists())throw Error('code not found');
      await F.setDoc(doc_('links',i.data().owner),{partner:user.uid,code});
      put('tm-owner',i.data().owner);listen();
    }
    if(a==='send'){const t=draft.trim();draft='';await send(t);}
    if(a==='sticker')await send(b.dataset.text);
    if(a==='stop'){
      await F.deleteDoc(doc_('links',owner()));
      if(get_('tm-share'))await F.deleteDoc(doc_('invites',get_('tm-share')));
      put('tm-share');put('tm-owner');listen();
    }
    if(a==='out'){put('tm-share');put('tm-owner');await F.signOut(auth);}
  }catch(err){fail(err);}
  redraw();
});
window.redraw();
if(config.apiKey)try{
  const [app,au,fs]=await Promise.all(['app','auth','firestore'].map(n=>import(V+n+'.js')));
  F={...au,...fs};
  const a=app.initializeApp(config);auth=au.getAuth(a);db=fs.getFirestore(a);
  au.onAuthStateChanged(auth,u=>{user=u;listen();push();redraw();});
}catch(e){fail(e);}
