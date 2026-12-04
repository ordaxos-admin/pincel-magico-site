import assert from "node:assert/strict";
import test from "node:test";
import {
  ADMISSION_STAGES, buildDemoAdmissionLeads, createAdmissionLead, getAdmissionStageLabel,
  getFollowUpQueue, mergeDemoAdmissionLeads, moveAdmissionLead, summarizeAdmissions, summarizeVacancies,
} from "../src/lib/school-admissions.mjs";

const TODAY = "2026-12-04";
const base = { id: 1, familyName: "Família Teste", childLabel: "Criança · 5 anos", segment: "Educação Infantil", source: "Instagram" };

test("cria um contato no primeiro estágio e valida os campos", () => {
  const leads = createAdmissionLead([], base, TODAY);
  assert.equal(leads[0].stage, "contact");
  assert.equal(leads[0].nextActionDate, TODAY);
  assert.throws(() => createAdmissionLead(leads, base, TODAY), /already exists/);
  assert.throws(() => createAdmissionLead([], { ...base, id: 2, familyName: "  " }, TODAY), TypeError);
  assert.throws(() => createAdmissionLead([], { ...base, id: 2, segment: "Superior" }, TODAY), TypeError);
  assert.throws(() => createAdmissionLead([], { ...base, id: 2, source: "Rádio" }, TODAY), TypeError);
  assert.throws(() => createAdmissionLead("x", base, TODAY), TypeError);
});

test("avança o contato etapa por etapa e exige data para a visita", () => {
  let leads = createAdmissionLead([], base, TODAY);
  assert.throws(() => moveAdmissionLead(leads, 1, "visit_scheduled", TODAY), RangeError);
  assert.throws(() => moveAdmissionLead(leads, 1, "visit_scheduled", TODAY, { visitDate: "2026-12-01" }), RangeError);
  leads = moveAdmissionLead(leads, 1, "visit_scheduled", TODAY, { visitDate: "2026-12-08" });
  assert.equal(leads[0].visitDate, "2026-12-08");
  assert.equal(leads[0].nextActionDate, "2026-12-08");
  leads = moveAdmissionLead(leads, 1, "visit_done", TODAY);
  leads = moveAdmissionLead(leads, 1, "preenrollment", TODAY);
  leads = moveAdmissionLead(leads, 1, "enrolled", TODAY);
  assert.equal(leads[0].stage, "enrolled");
  assert.equal(leads[0].nextActionDate, null);
  assert.throws(() => moveAdmissionLead(leads, 1, "contact", TODAY), /forward/);
  assert.throws(() => moveAdmissionLead(leads, 1, "lost", TODAY, { lostReason: "Preço" }), /cannot be marked/);
  assert.throws(() => moveAdmissionLead(leads, 99, "visit_done", TODAY), /not found/);
});

test("não pula etapas, exceto contato direto para pré-matrícula", () => {
  const leads = createAdmissionLead([], base, TODAY);
  assert.throws(() => moveAdmissionLead(leads, 1, "visit_done", TODAY), /skip/);
  assert.equal(moveAdmissionLead(leads, 1, "preenrollment", TODAY)[0].stage, "preenrollment");
  assert.throws(() => moveAdmissionLead(leads, 1, "nada", TODAY), TypeError);
});

test("marca como perdido com motivo e permite reabrir", () => {
  let leads = createAdmissionLead([], base, TODAY);
  assert.throws(() => moveAdmissionLead(leads, 1, "lost", TODAY), TypeError);
  assert.throws(() => moveAdmissionLead(leads, 1, "lost", TODAY, { lostReason: "Porque sim" }), TypeError);
  leads = moveAdmissionLead(leads, 1, "lost", TODAY, { lostReason: "Preço" });
  assert.equal(leads[0].stage, "lost");
  assert.equal(leads[0].nextActionDate, null);
  assert.equal(getAdmissionStageLabel("lost"), "Perdido");
  assert.throws(() => moveAdmissionLead(leads, 1, "visit_done", TODAY), /reopened/);
  leads = moveAdmissionLead(leads, 1, "contact", TODAY);
  assert.equal(leads[0].stage, "contact");
  assert.equal(leads[0].lostReason, null);
});

test("fila de retorno traz só quem precisa de contato hoje ou está atrasado", () => {
  const leads = buildDemoAdmissionLeads(TODAY);
  const queue = getFollowUpQueue(leads, TODAY);
  assert.ok(queue.length >= 3);
  assert.ok(queue.every((lead) => lead.stage !== "lost" && lead.stage !== "enrolled"));
  assert.ok(queue.every((lead) => lead.nextActionDate <= TODAY));
  const dates = queue.map((lead) => lead.nextActionDate);
  assert.deepEqual(dates, [...dates].sort());
  assert.deepEqual(getFollowUpQueue(null, TODAY), []);
});

test("resume o funil acumulado, conversão por origem e motivos de perda", () => {
  const summary = summarizeAdmissions(buildDemoAdmissionLeads(TODAY));
  assert.equal(summary.total, 9);
  assert.equal(summary.enrolled, 1);
  assert.equal(summary.lost, 2);
  assert.equal(summary.open, 6);
  assert.equal(summary.conversion, 11.1);
  assert.equal(summary.funnel.length, ADMISSION_STAGES.length);
  assert.equal(summary.funnel[0].reached, 9);
  assert.equal(summary.funnel[2].reached, 4);
  assert.equal(summary.funnel[4].reached, 1);
  assert.ok(summary.funnel.every((stage, index, list) => index === 0 || stage.reached <= list[index - 1].reached));
  const indicacao = summary.bySource.find((item) => item.source === "Indicação de família");
  assert.equal(indicacao.total, 3);
  assert.equal(indicacao.enrolled, 1);
  assert.deepEqual(summary.lostByReason.map((item) => item.reason).sort(), ["Distância", "Preço"]);
  assert.equal(summarizeAdmissions([]).conversion, 0);
});

test("calcula vagas por turma ativa e avisa quando falta capacidade", () => {
  const classes = [
    { id: 1, name: "2º ano", status: "Ativa", capacity: 20 },
    { id: 2, name: "3º ano", status: "Ativa", capacity: 10 },
    { id: 3, name: "4º ano", status: "Ativa" },
    { id: 4, name: "Antiga", status: "Inativa", capacity: 50 },
  ];
  const students = [
    { id: 1, classId: 1, status: "Ativa" }, { id: 2, classId: 1, status: "Ativo" },
    { id: 3, classId: 2, status: "Inativo" }, { id: 4, className: "3º ano", status: "Ativo" },
    { id: 5, classId: 3, status: "Ativo" },
  ];
  const summary = summarizeVacancies(classes, students);
  assert.equal(summary.classes.length, 3);
  assert.equal(summary.classes[0].vacancies, 18);
  assert.equal(summary.classes[1].occupied, 1);
  assert.equal(summary.classes[2].capacity, null);
  assert.equal(summary.withoutCapacity, 1);
  assert.equal(summary.totalCapacity, 30);
  assert.equal(summary.totalOccupied, 3);
  assert.equal(summary.totalVacancies, 27);
  assert.equal(summary.occupancyRate, 10);
  assert.equal(summarizeVacancies(null, []).totalCapacity, 0);
});

test("o seed de demonstração se mescla sem duplicar", () => {
  const merged = mergeDemoAdmissionLeads([{ id: 1, familyName: "Minha família" }], TODAY);
  assert.equal(merged.length, 9);
  assert.equal(merged[0].familyName, "Minha família");
  assert.equal(mergeDemoAdmissionLeads(merged, TODAY).length, 9);
});
