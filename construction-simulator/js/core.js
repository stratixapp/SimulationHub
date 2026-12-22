'use strict';
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const enc=new TextEncoder(),hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const pbk=async(p,salt)=>{const k=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:150000,hash:'SHA-256'},k,256))};
const uid=()=>crypto.randomUUID();
const S={user:null,project:null};
/* Dates are evaluated in the project time zone, not UTC */
const projTz=()=>{const z=S.project&&S.project.tz;if(!z)return undefined;try{new Intl.DateTimeFormat('en-CA',{timeZone:z});return z}catch{return undefined}};
const localDate=x=>{x=String(x||'');if(x.length<=10)return x;const d=new Date(x);if(isNaN(d))return x.slice(0,10);try{return d.toLocaleDateString('en-CA',{timeZone:projTz(),year:'numeric',month:'2-digit',day:'2-digit'})}catch{return d.toLocaleDateString('en-CA',{year:'numeric',month:'2-digit',day:'2-digit'})}};
const todayStr=(off=0)=>localDate(new Date(Date.now()+off*864e5).toISOString());
const once=f=>{let b=false;return async e=>{if(e&&e.preventDefault)e.preventDefault();if(b)return;b=true;try{return await f(e)}finally{b=false}}};
/* Data layer: every module talks to IndexedDB only through DB */
const DB=(()=>{let db;const ST=['users','projects','audit','meta','documents','revisions','transmittals','distribution','workitems','dailyreports','activities','files','handover','packages'];
const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('dotws',10);r.onupgradeneeded=()=>{const d=r.result;ST.forEach(s=>{if(d.objectStoreNames.contains(s))return;const o=d.createObjectStore(s,{keyPath:s==='meta'?'k':'id'});if(s==='users')o.createIndex('email','email',{unique:true});if(s==='projects')o.createIndex('code','code',{unique:false})});const ps=r.transaction.objectStore('projects');if(ps.indexNames.contains('code')&&ps.index('code').unique){ps.deleteIndex('code');ps.createIndex('code','code',{unique:false})}};r.onblocked=()=>alert('Please close other DOT Workspace tabs so the update can finish.');r.onsuccess=()=>{db=r.result;db.onversionchange=()=>{db.close();alert('DOT Workspace was updated in another tab. The page will reload.');location.reload()};ok()};r.onerror=()=>no(r.error)});
const tx=(s,m,f)=>new Promise((ok,no)=>{const t=db.transaction(s,m);const q=f(t.objectStore(s));t.oncomplete=()=>ok(q&&q.result);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)});
return{open,all:async s=>{const r=await tx(s,'readonly',o=>o.getAll());return s==='users'?r.sort((a,b)=>String(a.created).localeCompare(String(b.created))):r},get:(s,k)=>tx(s,'readonly',o=>o.get(k)),put:(s,v)=>tx(s,'readwrite',o=>o.put(v)),add:(s,v)=>tx(s,'readwrite',o=>o.add(v)),clear:s=>tx(s,'readwrite',o=>o.clear()),del:(s,k)=>tx(s,'readwrite',o=>o.delete(k)),wipe:async()=>{for(const s of ST)await tx(s,'readwrite',o=>o.clear())},
restore:(data,stores)=>new Promise((ok,no)=>{const t=db.transaction([...stores,'files'],'readwrite'),pids=new Set((data.projects||[]).map(p=>p.id));stores.forEach(s=>{const o=t.objectStore(s);o.clear();(data[s]||[]).forEach(r=>o.put(r))});const c=t.objectStore('files').openCursor();c.onsuccess=()=>{const cur=c.result;if(!cur)return;if(!pids.has(cur.value.projectId))cur.delete();cur.continue()};t.oncomplete=()=>ok();t.onerror=()=>no(t.error);t.onabort=()=>no(t.error||new Error('Restore was cancelled.'))})}})();
/* Roles and permission matrix (UI-level enforcement; see README limitations) */
const ROLES={admin:'System Administrator',pm:'Project Manager',dc:'Document Controller',qaqc:'QA/QC Coordinator',site:'Site Engineer',plan:'Planning Engineer',proc:'Procurement Engineer',hse:'HSE Officer',contracts:'Contracts Administrator',consultant:'Consultant Reviewer',client:'Client Representative',auditor:'Read-only Auditor'};
/* Workspaces: a self-registered account owns a separate workspace (ws = its user id). Records without ws belong to the main workspace. */
const inWs=r=>(r.ws||'')===((S.user&&S.user.ws)||'');
const wsUsers=async()=>(await DB.all('users')).filter(inWs);
const mainAdmin=()=>!!S.user&&S.user.role==='admin'&&!S.user.ws;
const cokey=()=>S.user&&S.user.ws?'company:'+S.user.ws:'company';
const getCo=async(d='')=>{const m=await DB.get('meta',cokey());if(m&&m.v)return m.v;if(S.user&&S.user.ws)return{name:d||'My workspace'};return{name:((await DB.get('meta','org'))||{}).v||d}};
async function wipeWorkspace(ws){const us=(await DB.all('users')).filter(u=>u.ws===ws),ps=(await DB.all('projects')).filter(p=>p.ws===ws),pid=new Set(ps.map(p=>p.id)),ids=[...us.map(u=>u.id),...ps.map(p=>p.id)];
const tid=new Set();for(const s of ['transmittals','documents','revisions','workitems','dailyreports','activities','handover','packages','files'])for(const r of await DB.all(s))if(pid.has(r.projectId)){if(s==='transmittals')tid.add(r.id);await DB.del(s,r.id)}
for(const r of await DB.all('distribution'))if(pid.has(r.projectId)||tid.has(r.transmittalId)||tid.has(r.tid))await DB.del('distribution',r.id);
for(const m of await DB.all('meta')){const k=String(m.k);if(k==='company:'+ws||ids.some(x=>k.includes(x)))await DB.del('meta',m.k)}
for(const a of await DB.all('audit'))if(a.ws===ws)await DB.del('audit',a.id);
for(const p of ps)await DB.del('projects',p.id);for(const u of us)await DB.del('users',u.id)}
const PERM={'project.create':['admin','pm'],'project.edit':['admin','pm'],'user.manage':['admin'],'data.erase':['admin'],'audit.view':['admin','pm','qaqc','auditor']};
PERM['doc.create']=PERM['doc.edit']=['admin','pm','dc'];PERM['doc.status']=['admin','pm','dc','consultant','client'];PERM['doc.approve']=['admin','pm','consultant','client'];
const MODS={};
const can=p=>!!S.user&&(PERM[p]||[]).includes(S.user.role);
const need=p=>{if(!can(p))throw new Error('Not permitted: '+p)};
/* Append-only audit trail, hash-chained (tamper-evident, not tamper-proof) */
async function audit(action,entity,detail){const ws=(S.user&&S.user.ws)||'',a=(await DB.all('audit')).filter(x=>(x.ws||'')===ws).sort((x,y)=>x.seq-y.seq),p=a[a.length-1];
const r={id:uid(),seq:(p?p.seq:0)+1,ts:new Date().toISOString(),user:S.user?S.user.email:'system',action,entity,detail:detail||'',prev:p?p.hash:'0',...(ws?{ws}:{})};
r.hash=await sha(JSON.stringify([r.seq,r.ts,r.user,r.action,r.entity,r.detail,r.prev]));await DB.put('audit',r)}
async function verifyAudit(ws){ws=ws===undefined?((S.user&&S.user.ws)||''):ws;const a=(await DB.all('audit')).filter(x=>(x.ws||'')===ws).sort((x,y)=>x.seq-y.seq);let p='0';for(const r of a){if(r.prev!==p||r.hash!==await sha(JSON.stringify([r.seq,r.ts,r.user,r.action,r.entity,r.detail,r.prev])))return false;p=r.hash}return true}
/* Auth */
const pwErr=p=>p.length<10?'Use at least 10 characters.':!/[A-Za-z]/.test(p)||!/\d/.test(p)?'Include letters and numbers.':'';
async function mkUser({name,email,role,password}){const salt=uid();return{id:uid(),name,email:email.toLowerCase(),role,salt,hash:await pbk(password,salt),active:true,created:new Date().toISOString()}}
async function login(email,pw){const u=(await DB.all('users')).find(x=>x.email===email.trim().toLowerCase());
if(!u||!u.active||u.hash!==await pbk(pw,u.salt)){S.user=null;await audit('login.failed','user',email.trim().toLowerCase());return false}
S.user=u;localStorage.setItem('dotws_s',JSON.stringify({uid:u.id,exp:Date.now()+8*36e5}));await audit('login','user',u.email);return true}
async function restore(){try{const s=JSON.parse(localStorage.getItem('dotws_s')||'null');if(!s||s.exp<Date.now())return false;const u=await DB.get('users',s.uid);if(!u||!u.active)return false;S.user=u;return true}catch{return false}}
async function logout(){await audit('logout','user',S.user.email);localStorage.removeItem('dotws_s');S.user=null}
