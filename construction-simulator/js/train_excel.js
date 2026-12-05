'use strict';
/* Excel practice: students download a workbook, do the work in real Excel, then type their answers here.
   The data is generated from the student's email and the batch name, so every student gets different numbers. */
const EX_ASOF='2026-11-20',EX_SELF=[['tbl','Convert the Register to an Excel Table (Ctrl+T) and name it tblRegister.'],['val','Add a Status drop-down (data validation list: Draft, Submitted, Under Review, Returned, Approved).'],['cf','Use conditional formatting to colour Overdue rows red.'],['lnk','Make the File Path column clickable with the HYPERLINK function or Insert > Link.'],['frz','Freeze the header row so it stays visible when you scroll.'],['prt','Set a print area, repeat the header row on each page and export the register as PDF.'],['prot','Protect the sheet so only Status and Responsible can be edited.']];
const hash32=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
const rng=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const DAY=864e5,isoD=ms=>new Date(ms).toISOString().slice(0,10),msOf=s=>Date.parse(s+'T00:00:00Z');
const EX_D=[['ARC','Architectural',['Floor Plan Level','Door Schedule Level','Ceiling Layout Level','Elevation Detail','Facade Detail Zone','Wall Type Schedule Block','Finishes Schedule Level','Stair Detail Core']],
['STR','Structural',['Slab Reinforcement Level','Column Schedule Zone','Beam Layout Level','Foundation Detail Block','Shear Wall Detail Core','Pile Layout Zone','Rebar Bending Schedule Level','Retaining Wall Section']],
['MEC','Mechanical',['Chilled Water Layout Level','AHU Schedule Plant','Ductwork Layout Level','Pump Room Layout Block','Ventilation Detail Zone','Fire Damper Schedule Level','Cooling Tower Layout Roof','Pipe Support Detail Zone']],
['ELE','Electrical',['Lighting Layout Level','Power Layout Level','LV Panel Schedule Block','Cable Tray Layout Level','Earthing Layout Zone','Fire Alarm Layout Level','Single Line Diagram Panel','Containment Detail Zone']],
['PLM','Plumbing',['Drainage Layout Level','Water Supply Riser Block','Sanitary Fixture Schedule Level','Pump Detail Plant','Hot Water Layout Level','Storm Drainage Zone','Grease Trap Detail Kitchen','Pipe Sleeve Layout Level']],
['CIV','Civil',['Road Layout Zone','Storm Water Network Block','Site Grading Plan Zone','Manhole Detail Type','Kerb Detail Section','Utility Corridor Layout Zone','Pavement Section Type','Boundary Wall Detail Zone']]];
const EX_P=[['Anil Kumar','anil.kumar@gulfbuild.example','Gulf Build Contracting'],['Rashid Khan','rashid.khan@gulfbuild.example','Gulf Build Contracting'],['Sara Thomas','sara.thomas@meridian.example','Meridian Engineering Consultants'],['Faisal Ahmed','faisal.ahmed@gulfmep.example','Gulf MEP Services'],['Meera Nair','meera.nair@gulfbuild.example','Gulf Build Contracting'],['John Mathew','john.mathew@meridian.example','Meridian Engineering Consultants']];
const EX_T=[['DWG','Drawing',.66,'02 Drawings'],['MAR','Material Approval Request',.14,'03 Material Submittals'],['MS','Method Statement',.1,'04 Method Statements and ITPs'],['ITP','Inspection & Test Plan',.1,'04 Method Statements and ITPs']];
const EX_S=[['Draft',.12],['Submitted',.2],['Under Review',.2],['Returned',.16],['Approved',.32]];
const nwdays=(a,b)=>{let n=0;for(let t=msOf(a);t<=msOf(b);t+=DAY){const w=new Date(t).getUTCDay();if(w&&w<6)n++}return n};
function exBuild(email,batch){const r=rng(hash32(String(email).toLowerCase()+'|'+(batch||'')+'|dot')),pick=a=>a[Math.floor(r()*a.length)],int=(a,b)=>a+Math.floor(r()*(b-a+1)),w=l=>{let x=r(),s=0;for(const[k,p]of l){s+=p;if(x<=s)return k}return l[l.length-1][0]};
const n=int(64,76),seq={},rows=[],asof=msOf(EX_ASOF);
for(let i=0;i<n;i++){const d=EX_D[i%EX_D.length],t=w(EX_T.map(x=>[x,x[2]])),k=d[0]+t[0];seq[k]=(seq[k]||0)+1;const st=w(EX_S),rev=pick(['A','A','B','B','C']),title=pick(d[2])+' '+int(1,9)+(t[0]==='DWG'?'':' '+t[1]),no=`TRN01-${d[0]}-${t[0]}-${String(seq[k]).padStart(4,'0')}`;
let sub='',due;if(st==='Draft')due=isoD(asof+int(5,40)*DAY);else{const s0=asof-int(8,110)*DAY;sub=isoD(s0);due=isoD(s0+int(10,35)*DAY)}
const p=pick(EX_P);rows.push({no,title,disc:d[1],type:t[1],rev,st,sub,due,resp:p[0],pages:int(1,60),path:`${t[3]}/${no}_Rev${rev}.pdf`})}
/* Make the answers unambiguous: one earliest due date, one discipline with most Returned */
const dated=rows.filter(x=>x.due).sort((a,b)=>a.due<b.due?-1:a.due>b.due?1:0);if(dated[1]&&dated[0].due===dated[1].due)dated[0].due=isoD(msOf(dated[0].due)-DAY);
const rc=()=>{const m={};rows.filter(x=>x.st==='Returned').forEach(x=>m[x.disc]=(m[x.disc]||0)+1);return Object.entries(m).sort((a,b)=>b[1]-a[1])};
for(let g=0;g<30;g++){const c=rc();if(c.length>1&&c[0][1]>c[1][1])break;const cand=rows.find(x=>x.disc===(c[0]?c[0][0]:'Structural')&&x.st!=='Returned'&&x.sub);if(!cand)break;cand.st='Returned'}
const Q=[];
const D=rows,un=D.length,top=rc()[0];
const ccount=(f)=>D.filter(f).length;
const stru=ccount(x=>x.disc==='Structural'&&x.st==='Under Review'),mech=ccount(x=>x.disc==='Mechanical'&&x.st==='Approved'),ov=ccount(x=>x.due<EX_ASOF&&x.st!=='Approved'),pg=D.filter(x=>x.disc==='Electrical'&&x.st==='Approved').reduce((a,x)=>a+x.pages,0);
const first=dated[0],lk=D[int(0,un-1)],dy=D.filter(x=>x.sub&&x.st!=='Draft')[int(0,10)],nw=D.filter(x=>x.due>EX_ASOF)[int(0,5)]||D[0];
Q.push({id:'q1',skill:'Remove Duplicates',text:`The register has duplicate rows. Remove the exact duplicates (Data > Remove Duplicates, all columns). How many documents remain?`,ans:un,kind:'num'},
{id:'q2',skill:'Sorting',text:'Sort the cleaned register by Due Date, oldest first. What is the Doc No. in the first row?',ans:first.no,kind:'txt'},
{id:'q3',skill:'Filtering',text:'Filter Discipline = Structural and Status = Under Review. How many rows are shown?',ans:stru,kind:'num'},
{id:'q4',skill:'COUNTIFS',text:'Use COUNTIFS: how many Mechanical documents have the status Approved?',ans:mech,kind:'num'},
{id:'q5',skill:'IF / IFS',text:`Add a Flag column with IF or IFS: "Overdue" when Due Date is before the As-of date on the Info sheet (${EX_ASOF}) and the status is not Approved. How many rows are Overdue?`,ans:ov,kind:'num'},
{id:'q6',skill:'XLOOKUP / VLOOKUP',text:`Use XLOOKUP or VLOOKUP with the Lookup sheet. What is the email address of the person responsible for ${lk.no}?`,ans:EX_P.find(p=>p[0]===lk.resp)[1],kind:'txt'},
{id:'q7',skill:'SUMIFS',text:'Use SUMIFS: what is the total of Pages for Electrical documents with status Approved?',ans:pg,kind:'num'},
{id:'q8',skill:'PivotTable',text:'Insert a PivotTable of Discipline by Status. Which discipline has the most Returned documents? (Type the discipline name.)',ans:top?top[0]:'',kind:'txt'},
{id:'q9',skill:'Date functions (DAYS)',text:`How many calendar days are there between the Submitted Date and the Due Date of ${dy.no}? (Due minus Submitted.)`,ans:Math.round((msOf(dy.due)-msOf(dy.sub))/DAY),kind:'num'},
{id:'q10',skill:'Date functions (NETWORKDAYS)',text:`Using NETWORKDAYS (Monday to Friday, both end dates included), how many working days are there from the As-of date (${EX_ASOF}) to the Due Date of ${nw.no}?`,ans:nwdays(EX_ASOF,nw.due),kind:'num'});
/* Shuffle and add exact duplicates */
const dups=[];for(let i=0;i<6;i++){const x=D[int(0,un-1)];dups.push({...x})}
const all=[...D,...dups];for(let i=all.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[all[i],all[j]]=[all[j],all[i]]}
return{rows:all,clean:D,Q,lookup:EX_P}}
function exNorm(q,v){v=String(v).trim();return q.kind==='num'?(v===''||!Number.isFinite(Number(v))?null:Number(v)):v.toLowerCase().replace(/\s+/g,' ')}
const exOk=(q,v)=>{const a=exNorm(q,v);return a!==null&&(q.kind==='num'?a===Number(q.ans):a===String(q.ans).toLowerCase())};
function exDownload(email,batch,key){if(!xok())return;const ex=exBuild(email,batch),wb=XLSX.utils.book_new(),d=s=>s?Math.round(msOf(s)/DAY)+25569:null;
const reg=[['Doc No.','Title','Discipline','Document Type','Rev','Status','Submitted Date','Due Date','Responsible','Pages','File Path','Flag'],...ex.rows.map(x=>[x.no,x.title,x.disc,x.type,x.rev,x.st,d(x.sub),d(x.due),x.resp,x.pages,x.path,''])],
ws=XLSX.utils.aoa_to_sheet(reg);ws['!cols']=[26,44,14,26,5,13,14,12,14,7,52,10].map(w=>({wch:w}));for(let R=1;R<reg.length;R++)for(const C of[6,7]){const c=ws[XLSX.utils.encode_cell({r:R,c:C})];if(c&&c.t==='n')c.z='yyyy-mm-dd'}
const ins=[['DOT Workspace - Excel practice workbook'],['Student',email],[''],['Work in the Register sheet. Do the remove-duplicates step first, then answer each question in the app (Training > Excel practice).'],['Use the Lookup sheet for XLOOKUP / VLOOKUP, and the Info sheet for the As-of date.'],[''],['Questions'],...ex.Q.map((q,i)=>[`${i+1}. ${q.skill}`,q.text]),[''],['Skills to practise in Excel (not auto-marked)'],...EX_SELF.map(x=>[x[1]])];
if(key){ins.push([''],['ANSWER KEY (teacher)']);ex.Q.forEach((q,i)=>ins.push([`${i+1}. ${q.skill}`,String(q.ans)]))}
const wi=XLSX.utils.aoa_to_sheet(ins);wi['!cols']=[{wch:34},{wch:110}];
const wl=XLSX.utils.aoa_to_sheet([['Responsible','Email','Company'],...ex.lookup]);wl['!cols']=[{wch:16},{wch:34},{wch:34}];
const wf=XLSX.utils.aoa_to_sheet([['As-of date',Math.round(msOf(EX_ASOF)/DAY)+25569],['Weekend','Saturday and Sunday are non-working in some UAE projects; here use Monday to Friday.']]);wf['!cols']=[{wch:14},{wch:60}];if(wf.B1)wf.B1.z='yyyy-mm-dd';
XLSX.utils.book_append_sheet(wb,wi,'Instructions');XLSX.utils.book_append_sheet(wb,ws,'Register');XLSX.utils.book_append_sheet(wb,wl,'Lookup');XLSX.utils.book_append_sheet(wb,wf,'Info');
XLSX.writeFile(wb,`excel-practice-${String(email).replace(/[^a-z0-9]+/gi,'_')}${key?'-ANSWER-KEY':''}.xlsx`);return ex}
MODS.tr_excel=async()=>{const s=await trSet(),pr=await trProg(),ex=exBuild(S.user.email,s.batch),tch=(+sessionStorage.getItem('trtch')||0)>Date.now();
$v.innerHTML=`<div class="head"><div><h1>Excel practice</h1><p class="lead">Do the work in real Excel with your own workbook, then enter your answers below.</p></div></div>${trTabs('tr_excel')}
<div class="panel" style="margin-bottom:14px"><h3>1. Download your workbook</h3><p>It contains a document register of about ${ex.clean.length} documents (with some duplicate rows), a Lookup sheet and an Info sheet. The data is unique to you.</p><button class="pri" id="dw" style="margin-top:12px">Download practice workbook (.xlsx)</button></div>
<div class="panel tw" style="margin-bottom:14px"><h3>2. Enter your answers</h3><table>${ex.Q.map((q,i)=>{const x=pr.excel[q.id]||{n:0},left=s.maxExcel?Math.max(0,s.maxExcel-x.n):Infinity;return`<tr><td style="width:30px">${i+1}</td><td><b>${esc(q.skill)}</b><br><span style="color:var(--muted)">${esc(q.text)}</span></td><td style="width:230px">${x.ok?`<span class="pill" style="background:#e5f5ec;border-color:#b8dfc8;color:var(--green)">Correct</span> <span class="mono">${esc(x.val)}</span>`:`<div style="display:flex;gap:6px"><input data-q="${q.id}" value="${esc(x.val||'')}" ${left===0?'disabled':''} style="margin:0"><button class="ghost" data-c="${q.id}" ${left===0?'disabled':''}>Check</button></div>${x.n?`<small style="color:var(--red)">Not correct${s.maxExcel?' · '+left+' tr'+(left===1?'y':'ies')+' left':''}</small>`:''}`}</td></tr>`}).join('')}</table></div>
<div class="panel"><h3>3. Skills you practise in Excel</h3><p>These cannot be marked automatically. Tick them when you have done them${s.countSelf?' (they count toward your score)':' (your teacher can ask to see your workbook)'}.</p>${EX_SELF.map(x=>`<label style="display:flex;gap:9px;align-items:flex-start"><input type="checkbox" data-s="${x[0]}" ${pr.self[x[0]]?'checked':''} style="width:auto;margin:3px 0 0">${esc(x[1])}</label>`).join('')}</div>${tch?`<p style="margin-top:12px;color:var(--muted);font-size:12px">Teacher view: answers are ${ex.Q.map(q=>esc(q.ans)).join(' · ')}</p>`:''}`;
$('#dw').onclick=()=>exDownload(S.user.email,s.batch,false);
document.querySelectorAll('[data-c]').forEach(b=>b.onclick=once(async()=>{const id=b.dataset.c,q=ex.Q.find(x=>x.id===id),val=$(`[data-q="${id}"]`).value;if(exNorm(q,val)===null)return toast('Enter an answer first.');const p2=await trProg(),x=p2.excel[id]||{n:0};if(s.maxExcel&&x.n>=s.maxExcel)return toast('No tries left.');x.n++;x.val=val.trim();x.ok=exOk(q,val);x.ts=new Date().toISOString();p2.excel[id]=x;await trPut(p2);await audit('training.excel','training',`${id}: ${x.ok?'correct':'wrong'}`);toast(x.ok?'Correct':'Not correct');MODS.tr_excel()}));
document.querySelectorAll('[data-s]').forEach(c=>c.onchange=async()=>{const p2=await trProg();p2.self[c.dataset.s]=c.checked;await trPut(p2)})};
