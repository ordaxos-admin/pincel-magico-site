const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ATTENDANCE_STATUSES = new Set(["Presente", "Falta", "Falta justificada", "Atrasado"]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const TASK_SUBMISSION_STATUSES = new Set(["Pendente", "Entregue", "Atrasada", "Corrigida"]);

export function upsertTaskSubmission(submissions, input) {
  if (!Array.isArray(submissions) || !isRecord(input)) throw new TypeError("Task submissions are required.");
  const { id, taskId, studentId, classId, className, status, submittedAt, feedback = "" } = input;
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(taskId) || taskId < 1 ||
      !Number.isSafeInteger(studentId) || studentId < 1 || !Number.isSafeInteger(classId) || classId < 1 ||
      typeof className !== "string" || !className.trim() || !TASK_SUBMISSION_STATUSES.has(status) ||
      typeof submittedAt !== "string" || (submittedAt && !DATE_PATTERN.test(submittedAt)) ||
      typeof feedback !== "string") {
    throw new TypeError("Submission requires a valid task, student, class, status and date.");
  }
  const existing = submissions.find((item) => item.taskId === taskId && item.studentId === studentId);
  const next = {
    id: existing?.id ?? id,
    taskId,
    studentId,
    classId,
    className: className.trim(),
    status,
    submittedAt,
    feedback: feedback.trim(),
  };
  return existing
    ? submissions.map((item) => item === existing ? next : item)
    : [...submissions, next];
}

export function getStudentTaskSubmission(submissions, taskId, studentId) {
  if (!Array.isArray(submissions) || !Number.isSafeInteger(taskId) || !Number.isSafeInteger(studentId)) return null;
  return submissions.find((item) => item.taskId === taskId && item.studentId === studentId) ?? null;
}

export function createSchoolClass(classes, input) {
  if (!Array.isArray(classes) || !isRecord(input)) throw new TypeError("Class data is required.");
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const stage = typeof input.stage === "string" ? input.stage.trim() : "";
  const year = input.year;
  const id = input.id;
  if (!name || !stage || !Number.isSafeInteger(year) || year < 2000 || year > 2100 ||
      !Number.isSafeInteger(id) || id < 1) {
    throw new TypeError("Class name, stage, year and valid identifier are required.");
  }
  if (classes.some((item) => item.id === id)) throw new Error("Class identifier already exists.");
  if (classes.some((item) => item.name?.trim().toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR") && item.year === year)) {
    throw new Error("A class with this name already exists for the school year.");
  }
  const capacity = input.capacity === undefined || input.capacity === null || input.capacity === ""
    ? undefined : Number(input.capacity);
  if (capacity !== undefined && (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 100)) {
    throw new RangeError("Class capacity must be an integer between 1 and 100.");
  }
  return [...classes, {
    id, name, stage, year,
    shift: typeof input.shift === "string" && input.shift.trim() ? input.shift.trim() : "A definir",
    room: typeof input.room === "string" && input.room.trim() ? input.room.trim() : "A definir",
    ...(capacity === undefined ? {} : { capacity }),
    status: "Ativa",
  }];
}

export function setSchoolClassStatus(classes, students, classId, status) {
  if (!Array.isArray(classes) || !Array.isArray(students) ||
      !Number.isSafeInteger(classId) || !["Ativa", "Inativa"].includes(status)) {
    throw new TypeError("Valid class status data is required.");
  }
  const target = classes.find((item) => item.id === classId);
  if (!target) throw new Error("Class not found.");
  if (status === "Inativa") {
    const activeStudents = students.filter((student) =>
      (student.classId === classId || (!Number.isSafeInteger(student.classId) && student.className === target.name)) &&
      !["Inativo", "Transferido", "Cancelado"].includes(student.status)
    );
    if (activeStudents.length) throw new Error("Transfer active students before inactivating this class.");
  }
  return classes.map((item) => item.id === classId ? { ...item, status } : item);
}

export function getClassesAssignedToStaff(classes, staff, staffId) {
  if (!Array.isArray(classes) || !Array.isArray(staff) || !Number.isSafeInteger(staffId)) return [];
  const member = staff.find((item) => item.id === staffId && item.status === "Ativa");
  if (!member || !Array.isArray(member.assignedClassIds)) return [];
  const assignedIds = new Set(member.assignedClassIds.filter((id) => Number.isSafeInteger(id)));
  return classes.filter((item) => item.status === "Ativa" && assignedIds.has(item.id));
}

export function createSchoolSubject(subjects, input) {
  if (!Array.isArray(subjects) || !isRecord(input)) throw new TypeError("Subject data is required.");
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const stage = typeof input.stage === "string" ? input.stage.trim() : "";
  const id = input.id;
  const weeklyHours = input.weeklyHours;
  if (!name || !stage || !Number.isSafeInteger(id) || id < 1 ||
      !Number.isInteger(weeklyHours) || weeklyHours < 1 || weeklyHours > 40) {
    throw new TypeError("Subject name, stage, identifier and weekly hours are required.");
  }
  if (subjects.some((item) => item.id === id)) throw new Error("Subject identifier already exists.");
  if (subjects.some((item) =>
    item.name?.trim().toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR") &&
    item.stage?.trim().toLocaleLowerCase("pt-BR") === stage.toLocaleLowerCase("pt-BR")
  )) throw new Error("A subject with this name already exists for the stage.");
  return [...subjects, { id, name, stage, weeklyHours, status: "Ativa" }];
}

function enrollmentDocumentCounts(enrollment) {
  const match = typeof enrollment?.documents === "string"
    ? enrollment.documents.match(/^(\d+)\s+de\s+(\d+)$/i)
    : null;
  const required = Number.isSafeInteger(enrollment?.documentsRequired)
    ? enrollment.documentsRequired
    : match ? Number(match[2]) : 4;
  const received = Number.isSafeInteger(enrollment?.documentsReceived)
    ? enrollment.documentsReceived
    : match ? Number(match[1]) : 0;
  return { required, received };
}

export function confirmSchoolEnrollment(enrollments, students, classes, enrollmentId, studentId, confirmedAt) {
  if (!Array.isArray(enrollments) || !Array.isArray(students) || !Array.isArray(classes) ||
      !Number.isSafeInteger(enrollmentId) || !Number.isSafeInteger(studentId) ||
      studentId < 1 || typeof confirmedAt !== "string" || !DATE_PATTERN.test(confirmedAt)) {
    throw new TypeError("Valid enrollment confirmation data is required.");
  }
  const enrollment = enrollments.find((item) => item.id === enrollmentId);
  if (!enrollment) throw new Error("Enrollment not found.");
  if (enrollment.status === "Matrícula confirmada" || enrollment.studentId) {
    throw new Error("Enrollment has already been confirmed.");
  }
  if (enrollment.status !== "Aguardando conferência") {
    throw new Error("Enrollment must be awaiting document review before confirmation.");
  }
  if (students.some((student) => student.id === studentId)) throw new Error("Student identifier already exists.");
  const { required, received } = enrollmentDocumentCounts(enrollment);
  if (!Number.isSafeInteger(required) || required < 1 || received < required) {
    throw new Error("All required enrollment documents must be checked before confirmation.");
  }
  const schoolClass = classes.find((item) =>
    item.status === "Ativa" && (
      Number.isSafeInteger(enrollment.classId)
        ? item.id === enrollment.classId
        : item.name === enrollment.className
    )
  );
  if (!schoolClass) throw new Error("Select an active class before confirming enrollment.");
  const student = {
    id: studentId,
    name: enrollment.name,
    className: schoolClass.name,
    classId: schoolClass.id,
    enrollmentId: enrollment.id,
    status: "Ativo",
  };
  const nextStudents = assignStudentToClass([...students, student], classes, studentId, schoolClass.id);
  const nextEnrollments = enrollments.map((item) => item.id === enrollmentId
    ? { ...item, classId: schoolClass.id, className: schoolClass.name, status: "Matrícula confirmada", documents: received + " de " + required, studentId, confirmedAt }
    : item
  );
  return { enrollments: nextEnrollments, students: nextStudents, student };
}

export function assignStudentToClass(students, classes, studentId, classId) {
  if (!Array.isArray(students) || !Array.isArray(classes)) throw new TypeError("Students and classes are required.");
  const student = students.find((item) => item.id === studentId);
  const schoolClass = classes.find((item) => item.id === classId && item.status === "Ativa");
  if (!student) throw new Error("Student not found.");
  if (!schoolClass) throw new Error("Active class not found.");
  const occupied = students.filter((item) =>
    item.id !== studentId &&
    (item.classId === classId || (!Number.isSafeInteger(item.classId) && item.className === schoolClass.name)) &&
    !["Inativo", "Transferido", "Cancelado"].includes(item.status)
  ).length;
  if (Number.isSafeInteger(schoolClass.capacity) && occupied >= schoolClass.capacity) {
    throw new Error("Class capacity has been reached.");
  }
  return students.map((item) => item.id === studentId
    ? { ...item, classId: schoolClass.id, className: schoolClass.name }
    : item
  );
}

export function recordAttendance(attendance, input) {
  if (!Array.isArray(attendance) || !isRecord(input)) throw new TypeError("Attendance records are required.");
  const { id, studentId, student, classId, className, date, status } = input;
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(studentId) || studentId < 1 ||
      !Number.isSafeInteger(classId) || classId < 1 || typeof student !== "string" || !student.trim() ||
      typeof className !== "string" || !className.trim() || typeof date !== "string" ||
      !DATE_PATTERN.test(date) || !ATTENDANCE_STATUSES.has(status)) {
    throw new TypeError("Attendance requires a student, class, valid date and known status.");
  }
  const existing = attendance.find((item) =>
    (item.studentId === studentId || (!Number.isSafeInteger(item.studentId) && item.student === student)) &&
    item.date === date
  );
  const next = {
    id: existing?.id ?? id,
    studentId,
    student: student.trim(),
    classId,
    className: className.trim(),
    date,
    status,
  };
  return existing
    ? attendance.map((item) => item === existing ? next : item)
    : [...attendance, next];
}

export function getAttendanceSummary(attendance, { classId, date } = {}) {
  if (!Array.isArray(attendance) || !Number.isSafeInteger(classId) || typeof date !== "string" || !DATE_PATTERN.test(date)) {
    return { total: 0, present: 0, absent: 0, excused: 0, late: 0, unmarked: 0, attendanceRate: 0 };
  }
  const records = attendance.filter((item) => item.classId === classId && item.date === date);
  const present = records.filter((item) => item.status === "Presente").length;
  const absent = records.filter((item) => item.status === "Falta").length;
  const excused = records.filter((item) => item.status === "Falta justificada").length;
  const late = records.filter((item) => item.status === "Atrasado").length;
  const marked = present + absent + excused + late;
  return {
    total: records.length,
    present,
    absent,
    excused,
    late,
    unmarked: 0,
    attendanceRate: marked ? Math.round(present / marked * 100) : 0,
  };
}

export function getMonthlyAttendanceSummary(attendance, students, { classId, className, month } = {}) {
  const empty = {
    month: null, total: 0, present: 0, absent: 0, excused: 0, late: 0,
    daysWithRecords: 0, studentsWithRecords: 0, attendanceRate: 0, students: [],
  };
  if (!Array.isArray(attendance) || !Array.isArray(students) ||
      !Number.isSafeInteger(classId) || typeof className !== "string" ||
      !className.trim() || typeof month !== "string" || !(/^[0-9]{4}-(0[1-9]|1[0-2])$/).test(month)) {
    return empty;
  }

  const eligibleStudents = students.filter((student) =>
    isRecord(student) &&
    Number.isSafeInteger(student.id) &&
    typeof student.name === "string" &&
    (student.classId === classId || (!Number.isSafeInteger(student.classId) && student.className === className)) &&
    !["Inativo", "Transferido", "Cancelado"].includes(student.status)
  );
  const classRecords = attendance.filter((item) =>
    isRecord(item) &&
    typeof item.date === "string" &&
    DATE_PATTERN.test(item.date) &&
    item.date.slice(0, 7) === month &&
    (item.classId === classId || (!Number.isSafeInteger(item.classId) && item.className === className)) &&
    ATTENDANCE_STATUSES.has(item.status) &&
    eligibleStudents.some((student) =>
      item.studentId === student.id || (!Number.isSafeInteger(item.studentId) && item.student === student.name)
    )
  );
  const monthlyStudents = eligibleStudents
    .map((student) => {
      const byDate = new Map();
      for (const item of classRecords) {
        if (item.studentId === student.id || (!Number.isSafeInteger(item.studentId) && item.student === student.name)) {
          byDate.set(item.date, item);
        }
      }
      const records = [...byDate.values()];
      const present = records.filter((item) => item.status === "Presente").length;
      const absent = records.filter((item) => item.status === "Falta").length;
      const excused = records.filter((item) => item.status === "Falta justificada").length;
      const late = records.filter((item) => item.status === "Atrasado").length;
      const total = present + absent + excused + late;
      return {
        studentId: student.id,
        student: student.name,
        total,
        present,
        absent,
        excused,
        late,
        attendanceRate: total ? Math.round(present / total * 100) : 0,
        lastRecordedDate: records.map((item) => item.date).sort().at(-1) ?? null,
      };
    })
    .sort((a, b) => a.student.localeCompare(b.student, "pt-BR"));

  const total = monthlyStudents.reduce((sum, item) => sum + item.total, 0);
  const present = monthlyStudents.reduce((sum, item) => sum + item.present, 0);
  const absent = monthlyStudents.reduce((sum, item) => sum + item.absent, 0);
  const excused = monthlyStudents.reduce((sum, item) => sum + item.excused, 0);
  const late = monthlyStudents.reduce((sum, item) => sum + item.late, 0);
  const recordedDates = new Set(classRecords.map((item) => item.date));

  return {
    month,
    total,
    present,
    absent,
    excused,
    late,
    daysWithRecords: recordedDates.size,
    studentsWithRecords: monthlyStudents.filter((item) => item.total > 0).length,
    attendanceRate: total ? Math.round(present / total * 100) : 0,
    students: monthlyStudents,
  };
}

export function buildClassDailyAttendance(attendance, students, schoolClass, date) {
  if (!Array.isArray(attendance) || !Array.isArray(students) || !isRecord(schoolClass) ||
      !Number.isSafeInteger(schoolClass.id) || typeof date !== "string" || !DATE_PATTERN.test(date)) return [];
  return students
    .filter((student) =>
      student.classId === schoolClass.id ||
      (!Number.isSafeInteger(student.classId) && student.className === schoolClass.name)
    )
    .filter((student) => !["Inativo", "Transferido", "Cancelado"].includes(student.status))
    .map((student) => ({
      studentId: student.id,
      student: student.name,
      classId: schoolClass.id,
      className: schoolClass.name,
      date,
      status: attendance.find((item) =>
        (item.studentId === student.id || (!Number.isSafeInteger(item.studentId) && item.student === student.name)) &&
        item.date === date
      )?.status ?? "Sem registro",
    }));
}
