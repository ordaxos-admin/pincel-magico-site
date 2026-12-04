import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, rm, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
const mkdtempAsync = promisify(mkdtemp);
const rmAsync = promisify(rm);

const base = (process.env.SCHOOL_BASE_URL || "http://127.0.0.1:3187").replace(/\/+$/, "");
const slug = process.env.SCHOOL_SLUG || "pincelmagico";
const storeKey = "pincelmagico-school-demo-v1";
const norm = "(v)=>String(v||'').replace(/\\s+/g,' ').trim()";

function browserPath() {
  const env = process.env.SCHOOL_BROWSER_PATH;
  if (env) {
    if (existsSync(env)) return env;
    throw new Error("SCHOOL_BROWSER_PATH does not exist: " + env);
  }
  const candidates = process.platform === "win32"
    ? ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"]
    : ["/usr/bin/microsoft-edge", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return candidates.find(existsSync) || (process.platform === "win32" ? "msedge" : "chromium");
}
async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const value = server.address().port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return value;
}
function tabExpr(label) {
  return "(()=>{const t=" + JSON.stringify(label) + ";const n=" + norm + ";const nav=document.querySelector('aside nav');const b=[...(nav?nav.querySelectorAll('button'):[])].find(x=>n(x.innerText)===t);if(!b)return false;b.click();return true;})()";
}
function articleActionExpr(title, action) {
  return "(()=>{const t=" + JSON.stringify(title) + ",q=" + JSON.stringify(action) + ";const n=" + norm + ";const a=[...document.querySelectorAll('article')].find(x=>n(x.innerText).includes(t));if(!a)return {error:'document card missing'};const b=[...a.querySelectorAll('button')].find(x=>n(x.innerText)===q);if(!b)return {error:'action missing',actions:[...a.querySelectorAll('button')].map(x=>n(x.innerText))};b.click();return true;})()";
}
function selectExpr(label, option) {
  return "(()=>{const t=" + JSON.stringify(label) + ",v=" + JSON.stringify(option) + ",n=" + norm + ";const l=[...document.querySelectorAll('label')].find(x=>n(x.innerText).startsWith(t));const s=l?l.querySelector('select'):null;if(!s)return false;const o=[...s.options].find(x=>n(x.textContent)===v);if(!o)return false;const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));return s.value===o.value;})()";
}
async function main() {
  const guardianUrl = base + "/" + slug + "/portal/responsavel";
  const response = await fetch(guardianUrl, { signal: AbortSignal.timeout(12000) });
  assert.equal(response.status, 200, "guardian route must be available");
  const port = await freePort();
  const profile = await mkdtempAsync(path.join(tmpdir(), "pincel-school-doc-e2e-"));
  let browser, socket, sequence = 0, spawnError;
  const pending = new Map();
  const exceptions = [];
  try {
    browser = spawn(browserPath(), [
      "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
      "--disable-extensions", "--disable-background-networking", "--user-data-dir=" + profile,
      "--remote-debugging-port=" + port, "--remote-allow-origins=*", "about:blank",
    ], { stdio: "ignore", windowsHide: true });
    browser.on("error", (error) => { spawnError = error; });
    let target;
    for (let i = 0; i < 100; i += 1) {
      if (spawnError) throw spawnError;
      if (browser.exitCode !== null) throw new Error("Edge exited before CDP was ready");
      try {
        const pages = await fetch("http://127.0.0.1:" + port + "/json/list").then((item) => item.json());
        target = pages.find((item) => item.type === "page");
        if (target?.webSocketDebuggerUrl) break;
      } catch {}
      await delay(200);
    }
    assert.ok(target?.webSocketDebuggerUrl, "CDP page unavailable");
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("CDP open timeout")), 12000);
      socket.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
      socket.addEventListener("error", (event) => { clearTimeout(timer); reject(new Error("CDP error " + event.message)); }, { once: true });
    });
    socket.addEventListener("message", (event) => {
      let message;
      try { message = JSON.parse(String(event.data)); } catch { return; }
      if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params?.exceptionDetails?.text || "runtime exception");
      if (!message.id || !pending.has(message.id)) return;
      const item = pending.get(message.id);
      pending.delete(message.id);
      clearTimeout(item.timer);
      message.error ? item.reject(new Error(item.method + ": " + message.error.message)) : item.resolve(message.result || {});
    });
    socket.addEventListener("close", () => {
      for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error("CDP closed")); }
      pending.clear();
    });
    function send(method, params = {}) {
      const id = ++sequence;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { pending.delete(id); reject(new Error("CDP timeout " + method)); }, 60000);
        pending.set(id, { resolve, reject, timer, method });
        socket.send(JSON.stringify({ id, method, params }));
      });
    }
    async function evaluate(expression) {
      const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result?.value;
    }
    async function wait(expression, label, timeout = 30000) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const value = await evaluate(expression);
        if (value) return value;
        await delay(150);
      }
      throw new Error("Timeout waiting for " + label);
    }
    async function navigate(url, identity) {
      await send("Page.navigate", { url });
      await wait("document.body&&document.body.innerText.includes(" + JSON.stringify(identity) + ")", identity, 60000);
      await wait("(()=>{try{const s=JSON.parse(localStorage.getItem(\"pincelmagico-school-demo-v1\")||'null');return Boolean(s?.operations?.demoDocumentChecklist?.length);}catch{return false;}})()", "portal demo store hydration", 30000);
    }

    async function openDocuments() {
      await wait(tabExpr("Documentos"), "Documentos tab active", 30000);
      await wait("document.body.innerText.includes('Certidão de nascimento')&&document.body.innerText.includes('Documento de identificação')", "document checklist");
      assert.equal(await evaluate("!document.body.innerText.includes('Registrar recebimento')"), true, "legacy enrollment receipt action must not appear in the document checklist");
    }
    async function clickDocument(title, action) {
      const result = await evaluate(articleActionExpr(title, action));
      assert.equal(result, true, title + " / " + action + ": " + JSON.stringify(result));
    }
    const stateExpr = "(()=>{const s=JSON.parse(localStorage.getItem(" + JSON.stringify(storeKey) + ")||'null');return s?.operations||null;})()";
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Log.enable");
    await navigate(guardianUrl, "ESPAÇO DO RESPONSÁVEL");
    const initialChecklistCount = await evaluate("(()=>{const o=" + stateExpr + ";return o?.demoDocumentChecklist?.length ?? 0;})()");
    assert.ok(initialChecklistCount >= 4, "initial document checklist seed missing");
    await openDocuments();

    await clickDocument("Certidão de nascimento", "Registrar entrega presencial (demonstração)");
    await wait("(()=>{const o=" + stateExpr + ";const d=o?.demoDocumentChecklist?.find(x=>x.id==='demo-doc-clara-birth');const e=o?.auditEvents?.filter(x=>x.entityId==='demo-doc-clara-birth');return d?.status==='received'&&Boolean(d.deliveredAt)&&e?.length===1&&e[0].eventType==='document.registered';})()", "guardian delivery and audit event");

    await navigate(base + "/" + slug + "/portal/secretaria", "Secretaria Escolar");
    await openDocuments();
    await wait("document.body.innerText.includes('Entrega registrada')", "secretariat receives delivery");
    await clickDocument("Certidão de nascimento", "Conferir e aprovar");
    await wait("(()=>{const o=" + stateExpr + ";const d=o?.demoDocumentChecklist?.find(x=>x.id==='demo-doc-clara-birth');const e=o?.auditEvents?.filter(x=>x.entityId==='demo-doc-clara-birth');return d?.status==='verified'&&Boolean(d.reviewedAt)&&d.reviewedBy==='secretaria-demo'&&e?.length===2&&e[1].metadata.status==='verified';})()", "verified document and event");

    await navigate(guardianUrl, "ESPAÇO DO RESPONSÁVEL");
    await openDocuments();
    await clickDocument("Documento de identificação", "Registrar entrega presencial (demonstração)");
    await wait("(()=>{const o=" + stateExpr + ";return o?.demoDocumentChecklist?.find(x=>x.id==='demo-doc-clara-identity')?.status==='received';})()", "second document delivery");

    await navigate(base + "/" + slug + "/portal/secretaria", "Secretaria Escolar");
    await openDocuments();
    assert.equal(await evaluate(selectExpr("Motivo padrão para solicitar correção", "Incompleto")), true, "correction reason selector unavailable");
    await clickDocument("Documento de identificação", "Solicitar correção");
    await wait("(()=>{const o=" + stateExpr + ";const d=o?.demoDocumentChecklist?.find(x=>x.id==='demo-doc-clara-identity');return d?.status==='correction_requested'&&d.reasonCode==='incomplete';})()", "correction request");

    await navigate(guardianUrl, "ESPAÇO DO RESPONSÁVEL");
    await openDocuments();
    await clickDocument("Documento de identificação", "Registrar nova entrega demonstrativa");
    await wait("(()=>{const o=" + stateExpr + ";const d=o?.demoDocumentChecklist?.find(x=>x.id==='demo-doc-clara-identity');const e=o?.auditEvents?.filter(x=>x.entityId==='demo-doc-clara-identity');return d?.status==='received'&&d.reviewedAt===null&&d.reviewedBy===null&&d.reasonCode===null&&e?.length===3&&e[1].metadata.status==='correction_requested'&&e[2].metadata.status==='received';})()", "resubmission and preserved history");

    const summary = await evaluate("(()=>{const o=" + stateExpr + ";return {checklist:o?.demoDocumentChecklist?.length,privateDocuments:o?.documents?.length,auditEvents:o?.auditEvents?.length,birthStatus:o?.demoDocumentChecklist?.find(x=>x.id==='demo-doc-clara-birth')?.status,identityStatus:o?.demoDocumentChecklist?.find(x=>x.id==='demo-doc-clara-identity')?.status,identityHistory:o?.auditEvents?.filter(x=>x.entityId==='demo-doc-clara-identity')?.map(x=>x.metadata.status),chainLinked:o?.auditEvents?.every((x,i)=>x.previousHash===(i===0?null:o.auditEvents[i-1].hash))};})()");
    assert.equal(summary.checklist, initialChecklistCount, "document actions must preserve the complete seeded checklist");
    assert.equal(summary.privateDocuments, 0);
    assert.equal(summary.auditEvents, 5);
    assert.equal(summary.birthStatus, "verified");
    assert.equal(summary.identityStatus, "received");
    assert.deepEqual(summary.identityHistory, ["received", "correction_requested", "received"]);
    assert.equal(summary.chainLinked, true);
    assert.equal(exceptions.length, 0, exceptions.join(" | "));
    console.log(JSON.stringify({
      result: "PASS",
      flow: "school-document-checklist-delivery-review-correction-resubmission",
      guardianDelivery: "PASS",
      secretariatVerification: "PASS",
      correctionRequest: "PASS",
      familyResubmission: "PASS",
      auditChain: "5 linked events",
      privateStorageCollection: "unchanged and empty",
      runtimeExceptions: exceptions.length,
      baseUrl: base,
    }, null, 2));
  } finally {
    if (socket && socket.readyState === WebSocket.OPEN) socket.close();
    if (browser?.pid) {
      if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(browser.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
      else browser.kill("SIGTERM");
    }
    await delay(1000);
    try { await rmAsync(profile, { recursive: true, force: true }); } catch {}
  }
}
main().catch((error) => { console.error(error?.stack || String(error)); process.exitCode = 1; });
