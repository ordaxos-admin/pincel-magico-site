const validIdentifier = (value) => Number.isSafeInteger(value) && value > 0;

function validAcknowledgements(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) =>
    item && typeof item === "object" &&
    validIdentifier(item.guardianId) &&
    typeof item.acknowledgedAt === "string" &&
    Number.isFinite(Date.parse(item.acknowledgedAt))
  );
}

export function isSchoolNoticeAcknowledged(notice, guardianId) {
  if (!notice || !validIdentifier(guardianId)) return false;
  return validAcknowledgements(notice.acknowledgements)
    .some((item) => item.guardianId === guardianId);
}

/** Returns only notices for the requested class and notices shared with every class. */
export function getVisibleSchoolNotices(notices, audience) {
  if (!Array.isArray(notices) || typeof audience !== "string") return [];
  return notices.filter((notice) =>
    notice && typeof notice === "object" &&
    (notice.audience === audience || notice.audience === "Todas as turmas")
  );
}

/** A family can acknowledge each notice once; retries are idempotent. */
export function acknowledgeSchoolNotice(notices, noticeId, guardianId, acknowledgedAt) {
  if (!Array.isArray(notices) || !validIdentifier(noticeId) ||
      !validIdentifier(guardianId) || typeof acknowledgedAt !== "string" ||
      !Number.isFinite(Date.parse(acknowledgedAt))) return Array.isArray(notices) ? notices : [];

  return notices.map((notice) => {
    if (!notice || notice.id !== noticeId || notice.requiresAcknowledgement !== true ||
        isSchoolNoticeAcknowledged(notice, guardianId)) return notice;

    return {
      ...notice,
      acknowledgements: [
        ...validAcknowledgements(notice.acknowledgements),
        { guardianId, acknowledgedAt },
      ],
    };
  });
}

/** Moves one family request to the answered state without mutating other messages. */
export function markFamilyMessageAnswered(messages, messageId, answeredAt, response = "") {
  if (!Array.isArray(messages) || !validIdentifier(messageId) ||
      typeof answeredAt !== "string" || !Number.isFinite(Date.parse(answeredAt))) {
    return Array.isArray(messages) ? messages : [];
  }

  return messages.map((message) =>
    message && message.id === messageId && message.status !== "Respondida"
      ? { ...message, status: "Respondida", answeredAt, ...(typeof response === "string" && response.trim() ? { response: response.trim() } : {}) }
      : message
  );
}
