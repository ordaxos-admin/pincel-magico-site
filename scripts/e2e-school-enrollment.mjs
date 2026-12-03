import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, rm, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
const mkdtempAsync=promisify(mkdtemp), rmAsync=promisify(rm);
const base=(process.env.SCHOOL_BASE_URL||"http://127.0.0.1:3000").replace(/\/+$/,"");
const slug=process.env.SCHOOL_SLUG||"pincelmagico";
const name=process.env.SCHOOL_E2E_NAME||("E2E Matricula "+Date.now());
const className="3º ano · Turma A", storeKey="pincelmagico-school-demo-v1";
function browserPath(){
 const env=process.env.SCHOOL_BROWSER_PATH;if(env){if(existsSync(env))return env;throw Error("SCHOOL_BROWSER_PATH missing: "+env);}
 const paths=process.platform==="win32"?["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe","C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"]:["/usr/bin/microsoft-edge","/usr/bin/google-chrome","/usr/bin/chromium","/usr/bin/chromium-browser"];
 return paths.find(existsSync)||(process.platform==="win32"?"msedge":"chromium");
}
async function port(){
 const s=createServer();await new Promise((r,j)=>{s.once("error",j);s.listen(0,"127.0.0.1",r);});
 const p=s.address().port;await new Promise((r,j)=>s.close(e=>e?j(e):r()));return p;
}
const normExpr="(v)=>String(v||'').replace(/\\s+/g,' ').trim()";
function tabExpr(label){return "(()=>{const t="+JSON.stringify(label)+";const n="+normExpr+";const nav=document.querySelector('nav');const b=[...(nav?nav.querySelectorAll('button'):[])].find(x=>n(x.innerText)===t);if(!b)return false;b.click();return true;})()";}
function rowExpr(n){return "(()=>{const t="+JSON.stringify(n)+";const f="+normExpr+";const r=[...document.querySelectorAll('tbody tr')].find(x=>f(x.innerText).includes(t));return r?f(r.innerText):null;})()";}
function rowHasExpr(n,f){return "(()=>{const t="+JSON.stringify(n)+",q="+JSON.stringify(f)+";const norm="+normExpr+";const r=[...document.querySelectorAll('tbody tr')].find(x=>norm(x.innerText).includes(t));const s=r?norm(r.innerText):'';return s.includes(q)?s:null;})()";}
function rowClickExpr(n,l){return "(()=>{const t="+JSON.stringify(n)+",q="+JSON.stringify(l)+";const norm="+normExpr+";const r=[...document.querySelectorAll('tbody tr')].find(x=>norm(x.innerText).includes(t));if(!r)return {error:'row missing'};const b=[...r.querySelectorAll('button')].find(x=>norm(x.innerText)===q);if(!b)return {error:'button missing',buttons:[...r.querySelectorAll('button')].map(x=>norm(x.innerText)),row:norm(r.innerText)};b.click();return true;})()";}
function inputExpr(l,v){return "(()=>{const t="+JSON.stringify(l)+",v="+JSON.stringify(v)+",norm="+normExpr+";const x=[...document.querySelectorAll('label')].find(y=>norm(y.innerText).startsWith(t));const i=x?x.querySelector('input'):null;if(!i)return false;const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;i.focus();s.call(i,v);i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));return i.value===v;})()";}
function selectExpr(l,v){return "(()=>{const t="+JSON.stringify(l)+",v="+JSON.stringify(v)+",norm="+normExpr+";const x=[...document.querySelectorAll('label')].find(y=>norm(y.innerText).startsWith(t));const s=x?x.querySelector('select'):null;if(!s)return false;const o=[...s.options].find(y=>norm(y.textContent)===v);if(!o)return false;const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));return s.value===o.value;})()";}
async function main(){
 const url=base+"/"+slug+"/portal/secretaria";
 let response;try{response=await fetch(url,{signal:AbortSignal.timeout(12000)});}catch(e){throw Error("Dev server unavailable at "+url+"; this E2E will not start another server. "+e.message);}
 assert.equal(response.status,200);
 const p=await port(),profile=await mkdtempAsync(path.join(tmpdir(),"pincel-school-e2e-"));
 let child,ws,seq=0,spawnError;const pending=new Map(),exceptions=[];
 try{
  child=spawn(browserPath(),["--headless=new","--disable-gpu","--no-first-run","--no-default-browser-check","--disable-extensions","--disable-background-networking","--user-data-dir="+profile,"--remote-debugging-port="+p,"--remote-allow-origins=*","about:blank"],{stdio:"ignore",windowsHide:true});
  child.on("error",e=>spawnError=e);
  let target;
  for(let i=0;i<100;i++){if(spawnError)throw spawnError;if(child.exitCode!==null)throw Error("Edge exited before CDP ready");try{const list=await fetch("http://127.0.0.1:"+p+"/json/list").then(r=>r.json());target=list.find(x=>x.type==="page");if(target?.webSocketDebuggerUrl)break;}catch{}await delay(200);}
  assert.ok(target?.webSocketDebuggerUrl,"CDP target unavailable");
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error("CDP open timeout")),12000);ws.addEventListener("open",()=>{clearTimeout(t);resolve();},{once:true});ws.addEventListener("error",e=>{clearTimeout(t);reject(Error("CDP error "+e.message));},{once:true});});
  ws.addEventListener("message",e=>{let m;try{m=JSON.parse(String(e.data));}catch{return;}if(m.method==="Runtime.exceptionThrown")exceptions.push(m.params?.exceptionDetails?.text||"runtime exception");if(!m.id||!pending.has(m.id))return;const x=pending.get(m.id);pending.delete(m.id);clearTimeout(x.timer);m.error?x.reject(Error(x.method+": "+m.error.message)):x.resolve(m.result||{});});
  ws.addEventListener("close",()=>{for(const x of pending.values()){clearTimeout(x.timer);x.reject(Error("CDP closed"));}pending.clear();});
  function send(method,params={}){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error("CDP timeout "+method));},60000);pending.set(id,{resolve,reject,timer,method});ws.send(JSON.stringify({id,method,params}));});}
  async function ev(expression){const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;}
  async function wait(expression,desc,ms=30000){const start=Date.now();let last;while(Date.now()-start<ms){try{const v=await ev(expression);if(v)return v;}catch(e){last=e;}await delay(150);}throw Error("Timeout "+desc+(last?": "+last.message:""));}
  async function clickTab(label){assert.equal(await ev(tabExpr(label)),true,"tab missing "+label);await delay(200);}
  async function waitRow(n,f,desc){return wait(rowHasExpr(n,f),desc,15000);}
  async function clickRow(n,l){const r=await ev(rowClickExpr(n,l));assert.equal(r,true,"row action "+l+" failed: "+JSON.stringify(r));await delay(180);}
  await send("Page.enable");await send("Runtime.enable");await send("Log.enable");await send("Page.navigate",{url});
  await wait("document.readyState==='complete'&&document.body&&document.body.innerText.includes('Secretaria Escolar')","secretary portal",60000);
  const nav=await ev("(()=>{const n=document.querySelector('nav');return n?[...n.querySelectorAll('button')].map(x=>String(x.innerText||'').replace(/\\s+/g,' ').trim()):[];})()");
  assert.ok(nav.includes("Matrículas")&&nav.includes("Estudantes")&&nav.includes("Documentos"),"secretary tabs missing");
  assert.ok(!nav.includes("Financeiro")&&!nav.includes("Mensalidades"),"secretary exposed finance-only tabs");
  await clickTab("Matrículas");
  await wait("([...document.querySelectorAll('h3')].some(x=>String(x.innerText||'').trim()==='Registrar pré-matrícula'))","pre-enrollment form");
  assert.equal(await ev(inputExpr("Nome fictício do solicitante",name)),true);
  assert.equal(await ev(inputExpr("Etapa de ensino","Ensino Fundamental")),true);
  assert.equal(await ev(selectExpr("Turma / destino",className)),true);
  const submit=await ev("(()=>{const h=[...document.querySelectorAll('h3')].find(x=>String(x.innerText||'').trim()==='Registrar pré-matrícula');const s=h?h.closest('section'):null;const f=s?s.querySelector('form'):null;const b=f?f.querySelector('button[type=submit]'):null;if(!b)return false;b.click();return true;})()");
  assert.equal(submit,true);await waitRow(name,"Pré-matrícula","created enrollment");
  await clickRow(name,"Avançar etapa");await waitRow(name,"Em análise","analysis stage");
  await clickRow(name,"Avançar etapa");await waitRow(name,"Aguardando documentos","documents stage");
  await clickTab("Documentos");await waitRow(name,"0 de 4","empty document checklist");
  for(let i=1;i<=4;i++){await clickRow(name,"Registrar recebimento");await waitRow(name,i+" de 4","document "+i+"/4");}
  await waitRow(name,"Aguardando conferência","documents reviewed");
  await clickTab("Matrículas");await waitRow(name,"Aguardando conferência","ready for confirmation");
  await clickRow(name,"Efetivar matrícula");const confirmed=await waitRow(name,"Matrícula confirmada","confirmed enrollment");
  assert.ok(confirmed.includes("Estudante #"),"student link missing");
  await clickTab("Estudantes");const studentRow=await waitRow(name,className,"student linked to class");
  const snapshot="(()=>{const raw=localStorage.getItem("+JSON.stringify(storeKey)+");const s=raw?JSON.parse(raw):null;const o=s&&s.operations;const es=(o&&o.enrollments||[]).filter(x=>x.name==="+JSON.stringify(name)+");const e=es[0];const ss=(o&&o.students||[]).filter(x=>e&&(x.id===e.studentId||x.enrollmentId===e.id));const t=ss[0];return {schemaVersion:s&&s.schemaVersion,enrollmentCount:es.length,status:e&&e.status,documentsRequired:e&&e.documentsRequired,documentsReceived:e&&e.documentsReceived,studentId:e&&e.studentId,enrollmentClassId:e&&e.classId,enrollmentClassName:e&&e.className,studentCount:ss.length,studentClassId:t&&t.classId,studentClassName:t&&t.className};})()";
  const before=await ev(snapshot);assert.equal(before.schemaVersion,1);assert.equal(before.enrollmentCount,1);assert.equal(before.status,"Matrícula confirmada");assert.equal(before.documentsRequired,4);assert.equal(before.documentsReceived,4);assert.ok(Number.isSafeInteger(before.studentId)&&before.studentId>0);assert.equal(before.enrollmentClassId,before.studentClassId);assert.equal(before.enrollmentClassName,className);assert.equal(before.studentClassName,className);assert.equal(before.studentCount,1);assert.ok(studentRow.includes(className));
  await send("Page.reload",{ignoreCache:true});await wait("document.readyState==='complete'&&document.body&&document.body.innerText.includes('Secretaria Escolar')","reload",60000);
  await clickTab("Matrículas");await waitRow(name,"Matrícula confirmada","persisted enrollment");
  await clickTab("Estudantes");await waitRow(name,className,"persisted student");
  const after=await ev(snapshot);assert.equal(after.enrollmentCount,1);assert.equal(after.studentCount,1);assert.equal(after.studentId,before.studentId);
  assert.equal(exceptions.length,0,"runtime exceptions "+exceptions.join(" | "));
  console.log(JSON.stringify({result:"PASS",flow:"secretary-pre-enrollment-to-confirmed-student",name,stages:["Pré-matrícula","Em análise","Aguardando documentos","Aguardando conferência","Matrícula confirmada"],documents:"4/4",studentId:before.studentId,className,canonicalStore:storeKey,persistenceAfterReload:"PASS",noDuplicateOnReload:"PASS",secretaryFinanceBoundary:"PASS",runtimeExceptions:0,baseUrl:base},null,2));
 }finally{
  if(ws&&ws.readyState===WebSocket.OPEN)ws.close();
  if(child?.pid){if(process.platform==="win32")spawnSync("taskkill",["/PID",String(child.pid),"/T","/F"],{stdio:"ignore",windowsHide:true});else child.kill("SIGTERM");}
  await delay(1200);for(let attempt=0;attempt<12;attempt++){try{await rmAsync(profile,{recursive:true,force:true});break;}catch(error){if(!["EBUSY","EPERM","ENOTEMPTY"].includes(error.code)||attempt===11){console.warn("Temporary Edge profile cleanup deferred: "+profile+" ("+error.code+")");break;}await delay(500+attempt*300);}}
 }
}
main().catch(e=>{console.error(e?.stack||String(e));process.exitCode=1;});
