import { DEMO_CLASS_NAMES } from "./school-demo-mocks.mjs";
/**
 * Builds a local YYYY-MM-DD value for native date inputs without UTC shifts.
 *
 * @param {number} [offsetDays=0]
 * @param {Date} [referenceDate=new Date()]
 * @returns {string}
 */
export function getDateInputValue(offsetDays = 0, referenceDate = new Date()) {
  if (
    !Number.isInteger(offsetDays) ||
    !(referenceDate instanceof Date) ||
    !Number.isFinite(referenceDate.getTime())
  ) return "";

  const date = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() + offsetDays,
  );
  const year = date.getFullYear().toString().padStart(4, "0");
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * @typedef {Object} DemoMaterial
 * @property {number} id
 * @property {string} title
 * @property {string} subject
 * @property {string} description
 * @property {string} className
 */

/**
 * Accepts both the current material shape and the legacy shape saved before
 * class targeting existed. Legacy entries are assigned to the demo student
 * class so existing browser data remains visible after the migration.
 *
 * @param {unknown} value
 * @returns {DemoMaterial[] | null}
 */
const validClassNames = new Set(DEMO_CLASS_NAMES);

export function normalizeMaterials(value) {
  if (!Array.isArray(value)) return null;

  return value
    .filter((item) =>
      typeof item === "object" &&
      item !== null &&
      !Array.isArray(item) &&
      Number.isSafeInteger(item.id) &&
      typeof item.title === "string" &&
      typeof item.subject === "string" &&
      typeof item.description === "string"
    )
    .map((item) => ({
      id: item.id,
      title: item.title,
      subject: item.subject,
      description: item.description,
      className: validClassNames.has(item.className) ? item.className : "3º ano · Turma A",
    }));
}

/**
 * @typedef {Object} DemoNotice
 * @property {number} id
 * @property {string} title
 * @property {string} body
 * @property {string} date
 * @property {string} audience
 */

const validAudiences = new Set([...validClassNames, "Todas as turmas"]);

/**
 * Migrates legacy notices to the all-classes audience while preserving
 * explicitly assigned audiences for current records.
 *
 * @param {unknown} value
 * @returns {DemoNotice[] | null}
 */
export function normalizeNotices(value) {
  if (!Array.isArray(value)) return null;

  return value
    .filter((item) =>
      typeof item === "object" &&
      item !== null &&
      !Array.isArray(item) &&
      Number.isSafeInteger(item.id) &&
      typeof item.title === "string" &&
      typeof item.body === "string" &&
      typeof item.date === "string"
    )
    .map((item) => ({
      id: item.id,
      title: item.title,
      body: item.body,
      date: item.date,
      audience: validAudiences.has(item.audience) ? item.audience : "Todas as turmas",
      ...(typeof item.category === "string" ? { category: item.category } : {}),
      ...(typeof item.requiresAcknowledgement === "boolean" ? { requiresAcknowledgement: item.requiresAcknowledgement } : {}),
      ...(Array.isArray(item.acknowledgements) ? {
        acknowledgements: item.acknowledgements
          .filter((entry) => entry && typeof entry === "object" &&
            Number.isSafeInteger(entry.guardianId) && entry.guardianId > 0 &&
            typeof entry.acknowledgedAt === "string" && Number.isFinite(Date.parse(entry.acknowledgedAt)))
          .map((entry) => ({ guardianId: entry.guardianId, acknowledgedAt: entry.acknowledgedAt })),
      } : {}),
    }));
}


/**
 * Returns only notices visible to a class, including notices addressed to all
 * classes. An invalid collection safely produces an empty list.
 *
 * @param {unknown} value
 * @param {string} audience
 * @returns {DemoNotice[]}
 */
export function getNoticesForAudience(value, audience) {
  if (!Array.isArray(value) || typeof audience !== "string") return [];

  return value.filter((notice) =>
    typeof notice === "object" &&
    notice !== null &&
    (notice.audience === audience || notice.audience === "Todas as turmas")
  );
}


/**
 * @typedef {Object} DemoTask
 * @property {number} id
 * @property {string} title
 * @property {string} subject
 * @property {string} due
 * @property {boolean} done
 * @property {string} className
 */

/**
 * Selects pending tasks for a class, ordered by the nearest valid due date.
 *
 * @param {unknown} value
 * @param {string} className
 * @param {number} [limit=3]
 * @returns {DemoTask[]}
 */
export function getUpcomingTasks(value, className, limit = 3) {
  if (!Array.isArray(value) || typeof className !== "string" || !Number.isSafeInteger(limit) || limit < 1) {
    return [];
  }

  return value
    .filter((task) => {
      if (
        typeof task !== "object" ||
        task === null ||
        Array.isArray(task) ||
        !Number.isSafeInteger(task.id) ||
        typeof task.title !== "string" ||
        typeof task.subject !== "string" ||
        typeof task.due !== "string" ||
        typeof task.done !== "boolean" ||
        task.done ||
        task.className !== className ||
        !/^\d{4}-\d{2}-\d{2}$/.test(task.due)
      ) return false;

      const date = new Date(task.due + "T00:00:00.000Z");
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === task.due;
    })
    .sort((a, b) => a.due.localeCompare(b.due) || a.id - b.id)
    .slice(0, limit);
}


/**
 * Filters valid task records by class, free-text query and calculated status.
 *
 * @param {unknown} value
 * @param {string} className
 * @param {string} [query]
 * @param {"todos"|"pendentes"|"atrasadas"|"concluidas"} [status]
 * @param {Date} [referenceDate]
 * @returns {Array<{id:number,title:string,subject:string,due:string,done:boolean,className:string}>}
 */
export function filterTasks(value, className, query = "", status = "todos", referenceDate = new Date()) {
  if (!Array.isArray(value) || typeof className !== "string") return [];

  const normalizedQuery = typeof query === "string"
    ? query.trim().toLocaleLowerCase("pt-BR")
    : "";
  const validStatuses = new Set(["todos", "pendentes", "atrasadas", "concluidas"]);
  const selectedStatus = validStatuses.has(status) ? status : "todos";

  return value.filter((task) => {
    if (
      typeof task !== "object" ||
      task === null ||
      Array.isArray(task) ||
      !Number.isSafeInteger(task.id) ||
      typeof task.title !== "string" ||
      task.title.trim().length === 0 ||
      typeof task.subject !== "string" ||
      !isValidDemoDate(task.due) ||
      typeof task.done !== "boolean" ||
      task.className !== className
    ) return false;

    const matchesQuery = !normalizedQuery ||
      (task.title + " " + task.subject).toLocaleLowerCase("pt-BR").includes(normalizedQuery);
    if (!matchesQuery) return false;

    const taskStatus = getTaskDueStatus(task, referenceDate);
    if (selectedStatus === "pendentes") return taskStatus === "Pendente";
    if (selectedStatus === "atrasadas") return taskStatus === "Atrasada";
    if (selectedStatus === "concluidas") return taskStatus === "Concluída";
    return true;
  }).sort((a, b) => a.due.localeCompare(b.due) || a.id - b.id);
}


/**
 * Toggles one task using the latest array snapshot.
 * Returns a new array and leaves unrelated tasks unchanged.
 *
 * @param {unknown} value
 * @param {number} taskId
 * @returns {DemoTask[]}
 */
export function toggleTaskCompletion(value, taskId) {
  if (!Array.isArray(value) || !Number.isSafeInteger(taskId)) return Array.isArray(value) ? value : [];

  let matched = false;
  return value.map((task) => {
    if (
      matched ||
      typeof task !== "object" ||
      task === null ||
      Array.isArray(task) ||
      task.id !== taskId ||
      typeof task.done !== "boolean"
    ) return task;

    matched = true;
    return { ...task, done: !task.done };
  });
}


/**
 * @typedef {Object} DemoTask
 * @property {number} id
 * @property {string} title
 * @property {string} subject
 * @property {string} due
 * @property {boolean} done
 * @property {string} className
 */

/**
 * @typedef {Object} SchoolEvent
 * @property {number} id
 * @property {string} title
 * @property {string} date
 * @property {string} time
 * @property {string} audience
 * @property {string} description
 */
const isValidDemoDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/**
 * Resolves a task's current status from completion and its local due date.
 * @param {unknown} task
 * @param {Date} [referenceDate]
 * @returns {"Concluída" | "Atrasada" | "Pendente"}
 */
export function getTaskDueStatus(task, referenceDate = new Date()) {
  if (typeof task !== "object" || task === null || Array.isArray(task)) return "Pendente";
  if (task.done === true) return "Concluída";
  if (task.done !== false || !isValidDemoDate(task.due)) return "Pendente";

  const today = getDateInputValue(0, referenceDate);
  if (!today) return "Pendente";
  return task.due < today ? "Atrasada" : "Pendente";
}

/**
 * Summarizes completion and overdue work for one demo class.
 * Invalid rows are ignored so dashboard metrics cannot count malformed data.
 * @param {unknown} value
 * @param {string} className
 * @param {Date} [referenceDate]
 * @returns {{total:number, completed:number, pending:number, overdue:number, completionRate:number}}
 */
export function getClassTaskSummary(value, className, referenceDate = new Date()) {
  if (!Array.isArray(value) || typeof className !== "string") {
    return { total: 0, completed: 0, pending: 0, overdue: 0, completionRate: 0 };
  }

  const validTasks = value.filter((task) =>
    typeof task === "object" &&
    task !== null &&
    !Array.isArray(task) &&
    task.className === className &&
    Number.isSafeInteger(task.id) &&
    typeof task.title === "string" &&
    typeof task.subject === "string" &&
    isValidDemoDate(task.due) &&
    typeof task.done === "boolean"
  );
  const completed = validTasks.filter((task) => task.done).length;
  const pending = validTasks.filter((task) => !task.done).length;
  const today = referenceDate instanceof Date && Number.isFinite(referenceDate.getTime())
    ? getDateInputValue(0, referenceDate)
    : "";
  const overdue = today
    ? validTasks.filter((task) => !task.done && task.due < today).length
    : 0;
  const total = validTasks.length;
  return {
    total,
    completed,
    pending,
    overdue,
    completionRate: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
}

/**
 * Migrates legacy tasks to the default demo class and discards malformed rows.
 *
 * @param {unknown} value
 * @returns {DemoTask[] | null}
 */
export function normalizeTasks(value) {
  if (!Array.isArray(value)) return null;

  return value
    .filter((task) =>
      typeof task === "object" &&
      task !== null &&
      !Array.isArray(task) &&
      Number.isSafeInteger(task.id) &&
      typeof task.title === "string" &&
      task.title.trim().length > 0 &&
      typeof task.subject === "string" &&
      typeof task.due === "string" &&
      isValidDemoDate(task.due) &&
      typeof task.done === "boolean"
    )
    .map((task) => ({
      id: task.id,
      title: task.title,
      subject: task.subject,
      due: task.due,
      done: task.done,
      className: validClassNames.has(task.className) ? task.className : "3º ano · Turma A",
    }));
}

/**
 * Validates saved school events and preserves events with known audiences.
 * Unknown or legacy audiences remain visible to all demo classes.
 *
 * @param {unknown} value
 * @returns {SchoolEvent[] | null}
 */
export function normalizeEvents(value) {
  if (!Array.isArray(value)) return null;

  return value
    .filter((event) =>
      typeof event === "object" &&
      event !== null &&
      !Array.isArray(event) &&
      Number.isSafeInteger(event.id) &&
      typeof event.title === "string" &&
      event.title.trim().length > 0 &&
      typeof event.date === "string" &&
      isValidDemoDate(event.date) &&
      typeof event.time === "string" &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(event.time) &&
      typeof event.description === "string"
    )
    .map((event) => ({
      id: event.id,
      title: event.title,
      date: event.date,
      time: event.time,
      audience: validAudiences.has(event.audience) ? event.audience : "Todas as turmas",
      description: event.description,
    }));
}

/**
 * Restores a complete portal snapshot from local storage or another tab.
 * Every collection is normalized independently; a missing/invalid collection
 * falls back to its supplied demo defaults.
 *
 * @param {unknown} raw
 * @param {{notices:unknown[],tasks:unknown[],materials:unknown[],events:unknown[]}} defaults
 * @returns {{notices:Array<Object>,tasks:DemoTask[],materials:Array<Object>,events:SchoolEvent[]}}
 */
export function restorePortalDemoState(raw, defaults) {
  const fallback = {
    notices: normalizeNotices(defaults?.notices) ?? [],
    tasks: normalizeTasks(defaults?.tasks) ?? [],
    materials: normalizeMaterials(defaults?.materials) ?? [],
    events: normalizeEvents(defaults?.events) ?? [],
  };

  if (typeof raw !== "string" || raw.length === 0) return fallback;

  try {
    const data = JSON.parse(raw);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return fallback;
    return {
      notices: normalizeNotices(data.notices) ?? fallback.notices,
      tasks: normalizeTasks(data.tasks) ?? fallback.tasks,
      materials: normalizeMaterials(data.materials) ?? fallback.materials,
      events: normalizeEvents(data.events) ?? fallback.events,
    };
  } catch {
    return fallback;
  }
}

/**
 * Serializes only the four canonical portal collections.
 * Invalid records are removed before data is written or broadcast.
 *
 * @param {{notices:unknown[],tasks:unknown[],materials:unknown[],events:unknown[]}} snapshot
 * @returns {string}
 */
export function serializePortalDemoState(snapshot) {
  const data = snapshot && typeof snapshot === "object" ? snapshot : {};
  return JSON.stringify({
    notices: normalizeNotices(data.notices) ?? [],
    tasks: normalizeTasks(data.tasks) ?? [],
    materials: normalizeMaterials(data.materials) ?? [],
    events: normalizeEvents(data.events) ?? [],
  });
}


/**
 * Builds a semicolon-delimited report for one class, using the same validated
 * task set and due-status rules as the portal. Values are escaped for CSV.
 *
 * @param {unknown} value
 * @param {string} className
 * @param {Date} [referenceDate]
 * @returns {string}
 */
export function buildClassTasksCsv(value, className, referenceDate = new Date()) {
  if (typeof className !== "string" || className.trim().length === 0) return "";

  const escapeCell = (value) => {
    const text = String(value ?? "");
    return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = ["Turma", "Atividade", "Componente", "Prazo de entrega", "Situação"];
  const rows = filterTasks(value, className, "", "todos", referenceDate).map((task) => [
    className,
    task.title,
    task.subject,
    new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(task.due + "T12:00:00")),
    getTaskDueStatus(task, referenceDate),
  ]);

  return [header, ...rows]
    .map((row) => row.map(escapeCell).join(";"))
    .join("\r\n");
}
