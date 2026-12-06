'use strict';

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parse and validate a Date of Birth (`YYYY-MM-DD`).
 * Empty values normalize to `null` unless `required: true`; malformed, impossible calendar,
 * or future dates return `valid: false`.
 */
function parseDob(rawValue, { required = false } = {}) {
  const missingResult = { valid: false, message: 'Date of birth is required.' };
  if (rawValue === undefined || rawValue === null) {
    return required ? missingResult : { valid: true, value: null };
  }

  const trimmed = String(rawValue).trim();
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'undefined') {
    return required ? missingResult : { valid: true, value: null };
  }

  const match = ISO_DATE_REGEX.exec(trimmed);
  if (!match) {
    return { valid: false, message: 'Date of birth must be a valid date (YYYY-MM-DD).' };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    return { valid: false, message: 'Date of birth must be a valid calendar date.' };
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  if (trimmed > todayIso) {
    return { valid: false, message: 'Date of birth cannot be in the future.' };
  }

  return { valid: true, value: trimmed };
}

module.exports = {
  parseDob
};
