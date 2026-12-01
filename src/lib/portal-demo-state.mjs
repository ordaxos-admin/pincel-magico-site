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
const validClassNames = new Set(["3º ano · Turma A", "4º ano · Turma A", "5º ano · Turma B"]);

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
        !/^\\d{4}-\\d{2}-\\d{2}$/.test(task.due)
      ) return false;

      const date = new Date(task.due + "T00:00:00.000Z");
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === task.due;
    })
    .sort((a, b) => a.due.localeCompare(b.due) || a.id - b.id)
    .slice(0, limit);
}
