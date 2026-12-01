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
export function normalizeMaterials(value) {
  if (!Array.isArray(value)) return null;

  return value
    .filter((item) =>
      typeof item === "object" &&
      item !== null &&
      !Array.isArray(item) &&
      typeof item.id === "number" &&
      typeof item.title === "string" &&
      typeof item.subject === "string" &&
      typeof item.description === "string"
    )
    .map((item) => ({
      id: item.id,
      title: item.title,
      subject: item.subject,
      description: item.description,
      className: typeof item.className === "string" ? item.className : "3º ano · Turma A",
    }));
}
