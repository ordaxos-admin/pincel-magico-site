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
const lessonDate = "2026-12-04";
const classTwoContent = "Leitura orientada e identificação das ideias principais · teste E2E";
const classThreeContent = "Conteúdo reservado à turma do 4º ano · teste E2E";
const revisedClassTwoContent = "Conteúdo revisado após conferência docente · teste E2E";

function browserPath() {
  const env = process.env.SCHOOL_BROWSER_PATH;
  if (env) {
    if (existsSync(env)) return env;
    throw new Error("SCHOOL_BROWSER_PATH missing: " + env);
  }
  const paths = process.platform === "win32"
    ? ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"]
    : ["/usr/bin/microsoft-edge", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return paths.find(existsSync) || (process.platform === "win32" ? "msedge" : "chromium");
}

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

const normalize = (value) => String(value || "").replace(/\s+/g, " ").trim();
const tabExpression = (label) => "(()=>{const n=" + normalize.toString() + ";const t=" + JSON.stringify(label) + ";const nav=document.querySelector('aside nav');const b=[...(nav?nav.querySelectorAll('button'):[])].find(x=>n(x.innerText)===t);if(!b)return false;if(b.getAttribute('aria-current')!=='page')b.click();return b.getAttribute('aria-current')==='page';})()";
function inputExpression(label, value) {
  return "(()=>{const t=" + JSON.stringify(label) + ",v=" + JSON.stringify(value) + ",n=" + normalize.toString() + ";const l=[...document.querySelectorAll('label')].find(x=>n(x.innerText).startsWith(t));const i=l?.querySelector('input');if(!i)return false;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,v);i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));return i.value===v;})()";
}
function textareaExpression(label, value) {
  return "(()=>{const t=" + JSON.stringify(label) + ",v=" + JSON.stringify(value) + ",n=" + normalize.toString() + ";const l=[...document.querySelectorAll('label')].find(x=>n(x.innerText).startsWith(t));const a=l?.querySelector('textarea');if(!a)return false;const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(a,v);a.dispatchEvent(new Event('input',{bubbles:true}));a.dispatchEvent(new Event('change',{bubbles:true}));return a.value===v;})()";
}
function selectExpression(label, value) {
  return "(()=>{const t=" + JSON.stringify(label) + ",v=" + JSON.stringify(value) + ",n=" + normalize.toString() + ";const l=[...document.querySelectorAll('label')].find(x=>n(x.innerText).startsWith(t));const s=l?.querySelector('select');if(!s)return false;const o=[...s.options].find(x=>n(x.textContent)===v);if(!o)return false;const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));return s.value===o.value;})()";
}

async function main() {
  const teacherUrl = base + "/" + slug + "/portal/docente";
  const studentUrl = base + "/" + slug + "/portal/aluno";
  const response = await fetch(teacherUrl, { signal: AbortSignal.timeout(12000) });
  assert.equal(response.status, 200);
  const port = await freePort();
  const profile = await mkdtempAsync(path.join(tmpdir(), "pincel-school-lesson-e2e-"));
  let child;
  let socket;
  let sequence = 0;
  let spawnError;
  const pending = new Map();
  const exceptions = [];

  try {
    child = spawn(browserPath(), [
      "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
      "--disable-extensions", "--disable-background-networking", "--user-data-dir=" + profile,
      "--remote-debugging-port=" + port, "--remote-allow-origins=*", "about:blank",
    ], { stdio: "ignore", windowsHide: true });
    child.on("error", (error) => { spawnError = error; });
    let target;
    for (let i = 0; i < 100; i += 1) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) throw new Error("Edge exited before CDP became ready.");
      try {
        const pages = await fetch("http://127.0.0.1:" + port + "/json/list").then((item) => item.json());
        target = pages.find((item) => item.type === "page");
        if (target?.webSocketDebuggerUrl) break;
      } catch {}
      await delay(200);
    }
    assert.ok(target?.webSocketDebuggerUrl, "CDP page target unavailable.");
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("CDP open timeout.")), 12000);
      socket.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
      socket.addEventListener("error", (error) => { clearTimeout(timer); reject(error); }, { once: true });
    });
    socket.addEventListener("message", (event) => {
      let message;
      try { message = JSON.parse(String(event.data)); } catch { return; }
      if (message.method === "Runtime.exceptionThrown") {
        exceptions.push(message.params?.exceptionDetails?.text || "runtime exception");
      }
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
        const timer = setTimeout(() => { pending.delete(id); reject(new Error("CDP timeout: " + method)); }, 60000);
        pending.set(id, { resolve, reject, timer, method });
        socket.send(JSON.stringify({ id, method, params }));
      });
    }
    async function evaluate(expression) {
      const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result?.value;
    }
    async function waitFor(expression, description, timeout = 30000) {
      const started = Date.now();
      let lastError;
      while (Date.now() - started < timeout) {
        try { const value = await evaluate(expression); if (value) return value; }
        catch (error) { lastError = error; }
        await delay(150);
      }
      throw new Error("Timeout waiting for " + description + (lastError ? ": " + lastError.message : ""));
    }
    async function clickTab(label) {
      await waitFor(tabExpression(label), "Active portal tab: " + label, 30000);
      await delay(150);
    }
    async function fill(expression, description) {
      assert.equal(await evaluate(expression), true, "Missing or unusable field: " + description);
    }
    async function saveCurrentLesson(buttonLabel = "Salvar registro da aula") {
      const saved = await evaluate("(()=>{const t=" + JSON.stringify(buttonLabel) + ";const n=v=>String(v||'').replace(/\\s+/g,' ').trim();const b=[...document.querySelectorAll('button')].find(x=>n(x.innerText)===t);if(!b)return false;b.click();return true;})()");
      assert.equal(saved, true, "Lesson save button missing: " + buttonLabel);
    }
    const storedLesson = (classId, subjectId, content) =>
      "(()=>{const s=JSON.parse(localStorage.getItem(" + JSON.stringify(storeKey) + ")||'null');return (s?.operations?.lessonJournal||[]).some(x=>x.classId===" + classId + "&&x.subjectId===" + subjectId + "&&x.lessonDate===" + JSON.stringify(lessonDate) + "&&x.content===" + JSON.stringify(content) + ");})()";
    const storedRevision = (classId, subjectId, content, previousContent) =>
      "(()=>{const s=JSON.parse(localStorage.getItem(" + JSON.stringify(storeKey) + ")||'null');const x=(s?.operations?.lessonJournal||[]).find(item=>item.classId===" + classId + "&&item.subjectId===" + subjectId + "&&item.lessonDate===" + JSON.stringify(lessonDate) + ");return x?.revision===2&&x?.content===" + JSON.stringify(content) + "&&x?.revisionHistory?.length===1&&x?.revisionHistory?.[0]?.content===" + JSON.stringify(previousContent) + ";})()";

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Log.enable");
    await send("Page.navigate", { url: teacherUrl });
    await waitFor("document.readyState==='complete'&&document.body&&document.body.innerText.includes('Marina Costa')", "teacher portal", 60000);
    await clickTab("Diário de aula");
    const baselineLessonCount = await evaluate("(()=>{const s=JSON.parse(localStorage.getItem(" + JSON.stringify(storeKey) + ")||'null');return s?.operations?.lessonJournal?.length ?? 0;})()");

    await fill(inputExpression("Data da aula", lessonDate), "lesson date");
    await fill(selectExpression("Componente curricular", "Língua Portuguesa"), "first lesson subject");
    await fill(textareaExpression("Conteúdo ministrado", classTwoContent), "lesson content");
    await fill(textareaExpression("Atividades e estratégias", "Leitura compartilhada e discussão em grupo."), "lesson activities");
    await fill(textareaExpression("Orientações para casa", "Registrar três ideias principais."), "lesson homework");
    await saveCurrentLesson();
    await waitFor(storedLesson(2, 1, classTwoContent), "lesson saved in canonical store");
    const editClicked = await evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(x=>String(x.innerText||'').trim()==='Editar registro');if(!b)return false;b.click();return true;})()");
    assert.equal(editClicked, true, "Teacher edit control missing.");
    await fill(textareaExpression("Conteúdo ministrado", revisedClassTwoContent), "revised lesson content");
    await saveCurrentLesson("Salvar alterações do registro");
    await waitFor(storedRevision(2, 1, revisedClassTwoContent, classTwoContent), "revision audit preserved in canonical record");

    await fill(selectExpression("Turma", "4º ano · Turma A"), "second lesson class");
    await fill(inputExpression("Data da aula", lessonDate), "second lesson date");
    await fill(selectExpression("Componente curricular", "Matemática"), "second lesson subject");
    await fill(textareaExpression("Conteúdo ministrado", classThreeContent), "second lesson content");
    await saveCurrentLesson();
    await waitFor(storedLesson(3, 2, classThreeContent), "second class lesson saved in canonical store");

    const count = await evaluate("(()=>{const s=JSON.parse(localStorage.getItem(" + JSON.stringify(storeKey) + ")||'null');return (s?.operations?.lessonJournal||[]).length;})()");
    assert.equal(count, baselineLessonCount + 2, "Expected exactly two new class-specific lesson entries.");

    await send("Page.reload", { ignoreCache: true });
    await waitFor("document.readyState==='complete'&&document.body&&document.body.innerText.includes('Marina Costa')", "teacher portal reload", 60000);
    await clickTab("Diário de aula");
    await waitFor("document.body.innerText.includes(" + JSON.stringify(revisedClassTwoContent) + ")", "teacher sees persisted latest revision");
    assert.equal(await evaluate("document.body.innerText.includes('Histórico de versões (1)')"), true, "Teacher should see the revision history summary.");

    await send("Page.navigate", { url: studentUrl });
    await waitFor("document.readyState==='complete'&&document.body&&document.body.innerText.includes('Clara Matos')", "student portal", 60000);
    await clickTab("Conteúdo das aulas");
    await waitFor("document.body.innerText.includes(" + JSON.stringify(revisedClassTwoContent) + ")", "student sees linked-class lesson latest revision");
    assert.equal(await evaluate("document.body.innerText.includes('Histórico de versões (1)')"), true, "Student should be able to inspect the read-only revision history.");
    assert.equal(await evaluate("(()=>{const s=[...document.querySelectorAll('summary')].find(x=>x.innerText.includes('Histórico de versões'));if(!s)return false;s.click();return true;})()"), true, "Revision history summary missing.");
    await waitFor("document.body.innerText.includes(" + JSON.stringify(classTwoContent) + ")", "student can inspect previous read-only version");
    assert.equal(await evaluate("!document.body.innerText.includes(" + JSON.stringify(classThreeContent) + ")"), true, "Student must not see another class lesson.");
    assert.equal(await evaluate("!document.querySelector('textarea[required]')"), true, "Student lesson journal must be read-only.");
    assert.equal(await evaluate("!([...document.querySelectorAll('button')].some(x=>String(x.innerText||'').trim()==='Editar registro'))"), true, "Student must not edit lesson journal.");
    assert.equal(await evaluate("!([...document.querySelectorAll('button')].some(x=>String(x.innerText||'').trim()==='Salvar registro da aula'))"), true, "Student must not create lesson entries.");
    assert.equal(exceptions.length, 0, "Runtime exceptions: " + exceptions.join(" | "));

    console.log(JSON.stringify({
      result: "PASS",
      flow: "teacher-lesson-journal-and-student-read-only",
      canonicalCollection: "operations.lessonJournal",
      teacherWrites: 3,
      revisionAudit: "PASS",
      classIsolation: "PASS",
      persistenceAfterReload: "PASS",
      studentReadOnly: "PASS",
      runtimeExceptions: 0,
      baseUrl: base,
    }, null, 2));
  } finally {
    if (socket && socket.readyState === WebSocket.OPEN) socket.close();
    if (child?.pid) {
      if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
      else child.kill("SIGTERM");
    }
    await delay(1000);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      try { await rmAsync(profile, { recursive: true, force: true }); break; }
      catch (error) {
        if (!["EBUSY", "EPERM", "ENOTEMPTY"].includes(error.code) || attempt === 9) {
          console.warn("Temporary Edge profile cleanup deferred: " + profile);
          break;
        }
        await delay(500 + attempt * 250);
      }
    }
  }
}

main().catch((error) => { console.error(error?.stack || String(error)); process.exitCode = 1; });
