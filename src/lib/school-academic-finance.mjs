const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export function isValidGrade(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 10;
}

export function upsertGrade(grades, input) {
  if (!Array.isArray(grades)) throw new TypeError("A grade collection is required.");
  if (!Number.isSafeInteger(input?.assessmentId) || input.assessmentId < 1) {
    throw new TypeError("A valid assessment is required.");
  }
  if (!Number.isSafeInteger(input?.studentId) || input.studentId < 1) {
    throw new TypeError("A valid student is required.");
  }
  if (!isValidGrade(input.score)) throw new RangeError("A grade must be between 0 and 10.");
  const existingIndex = grades.findIndex((item) =>
    item?.assessmentId === input.assessmentId && item?.studentId === input.studentId
  );
  const existing = existingIndex >= 0 ? grades[existingIndex] : null;
  const next = {
    id: existing?.id ?? input.id,
    assessmentId: input.assessmentId,
    studentId: input.studentId,
    score: roundMoney(input.score),
    feedback: typeof input.feedback === "string" ? input.feedback.trim() : "",
    updatedAt: typeof input.updatedAt === "string" ? input.updatedAt : "",
  };
  if (!Number.isSafeInteger(next.id) || next.id < 1) throw new TypeError("A valid grade identifier is required.");
  if (!existing) return [...grades, next];

  let retained = false;
  return grades.flatMap((item) => {
    if (item?.assessmentId !== input.assessmentId || item?.studentId !== input.studentId) return [item];
    if (retained) return [];
    retained = true;
    return [next];
  });
}

export function resolveReportCardGrade(grades, studentId, assessmentId) {
  if (!Array.isArray(grades) || !Number.isSafeInteger(studentId) || studentId < 1 ||
      !Number.isSafeInteger(assessmentId) || assessmentId < 1) {
    return { status: "missing", grade: null };
  }
  const matches = grades.filter((item) =>
    item?.assessmentId === assessmentId && item?.studentId === studentId
  );
  if (matches.length === 0) return { status: "missing", grade: null };
  if (matches.length > 1) return { status: "ambiguous", grade: null };
  if (!isValidGrade(matches[0].score)) return { status: "invalid", grade: null };
  return { status: "valid", grade: matches[0] };
}

export function calculateReportCard({ studentId, className, termId, assessments, grades, subjects }) {
  if (!Number.isSafeInteger(studentId) || studentId < 1 || typeof className !== "string" ||
      !Number.isSafeInteger(termId) || termId < 1 || !Array.isArray(assessments) ||
      !Array.isArray(grades) || !Array.isArray(subjects)) {
    return { studentId, className, termId, subjects: [], overallAverage: null, completedAssessments: 0, pendingAssessments: 0 };
  }
  const subjectMap = new Map(subjects.map((item) => [item.id, item.name]));
  const resolveGrade = (assessmentId) => {
    const result = resolveReportCardGrade(grades, studentId, assessmentId);
    return result.status === "valid" ? result.grade : null;
  };
  const selected = assessments.filter((item) =>
    item?.className === className && item?.termId === termId && subjectMap.has(item.subjectId) &&
    Number.isFinite(item.weight) && item.weight > 0
  );
  const rows = [...new Set(selected.map((item) => item.subjectId))].map((subjectIdValue) => {
    const subjectAssessments = selected.filter((item) => item.subjectId === subjectIdValue);
    const values = subjectAssessments.map((assessment) => {
      const grade = resolveGrade(assessment.id);
      return grade
        ? { score: grade.score, weight: assessment.weight }
        : null;
    }).filter(Boolean);
    const weight = values.reduce((total, item) => total + item.weight, 0);
    const average = weight ? roundMoney(values.reduce((total, item) => total + item.score * item.weight, 0) / weight) : null;
    return {
      subjectId: subjectIdValue,
      subject: subjectMap.get(subjectIdValue),
      average,
      completedAssessments: values.length,
      pendingAssessments: subjectAssessments.length - values.length,
    };
  });
  const graded = selected.map((assessment) => {
    const grade = resolveGrade(assessment.id);
    return grade ? { score: grade.score, weight: assessment.weight } : null;
  }).filter(Boolean);
  const totalWeight = graded.reduce((total, item) => total + item.weight, 0);
  const overallAverage = totalWeight
    ? roundMoney(graded.reduce((total, item) => total + item.score * item.weight, 0) / totalWeight)
    : null;
  return {
    studentId,
    className,
    termId,
    subjects: rows,
    overallAverage,
    completedAssessments: graded.length,
    pendingAssessments: selected.length - graded.length,
  };
}

export function calculateChargeBalance(charge) {
  if (!charge || !Number.isFinite(charge.amount) || charge.amount < 0) return 0;
  const paidAmount = Number.isFinite(charge.paidAmount)
    ? Math.max(0, charge.paidAmount)
    : charge.status === "Recebido" ? charge.amount : 0;
  return roundMoney(Math.max(0, charge.amount - paidAmount));
}

export function generateMonthlyCharges(plans, bills, competence, idFactory = () => Date.now()) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(competence)) {
    throw new TypeError("Competence must use YYYY-MM.");
  }
  if (!Array.isArray(plans) || !Array.isArray(bills)) throw new TypeError("Plans and charges must be arrays.");
  const [year, month] = competence.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const created = [];
  for (const plan of plans) {
    if (plan?.status !== "Ativo" || !Number.isSafeInteger(plan.id) || !Number.isSafeInteger(plan.studentId) ||
        typeof plan.student !== "string" || !Number.isFinite(plan.monthlyAmount) || plan.monthlyAmount <= 0 ||
        !Number.isInteger(plan.dueDay) || plan.dueDay < 1 || plan.dueDay > 31) continue;
    if (typeof plan.startCompetence === "string" && plan.startCompetence > competence) continue;
    const alreadyExists = bills.some((item) =>
      item?.planId === plan.id && item?.competence === competence
    );
    if (alreadyExists) continue;
    const amount = roundMoney(plan.monthlyAmount - Math.max(0, Number(plan.discountAmount) || 0));
    if (amount <= 0) continue;
    const id = idFactory();
    if (!Number.isSafeInteger(id) || id < 1) throw new TypeError("The charge id factory returned an invalid identifier.");
    created.push({
      id,
      studentId: plan.studentId,
      student: plan.student,
      planId: plan.id,
      competence,
      category: "Mensalidade",
      reference: "Mensalidade · " + competence,
      due: competence + "-" + String(Math.min(plan.dueDay, lastDay)).padStart(2, "0"),
      amount,
      paidAmount: 0,
      status: "Em aberto",
    });
  }
  return [...bills, ...created];
}

export function registerPayment(bills, payments, input) {
  if (!Array.isArray(bills) || !Array.isArray(payments)) throw new TypeError("Bills and payments must be arrays.");
  if (!Number.isSafeInteger(input?.chargeId) || input.chargeId < 1) throw new TypeError("A valid charge is required.");
  if (!Number.isFinite(input?.amount) || input.amount <= 0) throw new RangeError("Payment amount must be greater than zero.");
  if (!Number.isSafeInteger(input?.id) || input.id < 1) throw new TypeError("A valid payment identifier is required.");
  if (typeof input.paidAt !== "string" || !input.paidAt) throw new TypeError("Payment date is required.");
  if (typeof input.method !== "string" || !input.method.trim()) throw new TypeError("Payment method is required.");
  const index = bills.findIndex((item) => item.id === input.chargeId);
  if (index < 0) throw new Error("Charge not found.");
  const charge = bills[index];
  const balance = calculateChargeBalance(charge);
  const amount = roundMoney(input.amount);
  if (amount > balance) throw new RangeError("Payment exceeds the outstanding balance.");
  const paidAmount = roundMoney((Number(charge.paidAmount) || 0) + amount);
  const nextCharge = {
    ...charge,
    paidAmount,
    status: paidAmount >= charge.amount ? "Recebido" : "Parcial",
  };
  const nextPayment = {
    id: input.id,
    chargeId: charge.id,
    studentId: charge.studentId ?? null,
    student: charge.student,
    amount,
    paidAt: input.paidAt,
    method: input.method.trim(),
    note: typeof input.note === "string" ? input.note.trim() : "",
  };
  return {
    bills: bills.map((item, itemIndex) => itemIndex === index ? nextCharge : item),
    payments: [...payments, nextPayment],
    balance: calculateChargeBalance(nextCharge),
  };
}
