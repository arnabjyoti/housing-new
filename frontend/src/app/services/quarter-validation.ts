export interface QuarterSectorOption {
  id?: unknown;
  locationId?: unknown;
}

export interface QuarterFieldValidationInput {
  loc_id?: unknown;
  sec_id?: unknown;
  qrtr_type?: unknown;
  qrtr_no?: unknown;
  sectors?: QuarterSectorOption[] | null;
}

export interface ToastrLike {
  warning: (message: string, title?: string, override?: Record<string, unknown>) => unknown;
}

export interface QuarterFieldValidationResult {
  valid: boolean;
  message?: string;
  trimmedQuarterNo: string;
}

/**
 * Returns true when a form field is null, undefined, or whitespace-only.
 */
export function isBlankValue(value: unknown): boolean {
  return value === null || value === undefined || String(value).trim() === '';
}

/**
 * Normalizes a form value to a trimmed string (empty string when null/undefined).
 */
export function trimString(value: unknown): string {
  return value === null || value === undefined ? '' : String(value).trim();
}

function failValidation(message: string, toastr?: ToastrLike): QuarterFieldValidationResult {
  if (toastr) {
    toastr.warning(message, 'Warning', { disableTimeOut: false });
  }
  return { valid: false, message, trimmedQuarterNo: '' };
}

/**
 * Validates required quarter fields (location, sector, quarter type, and quarter number)
 * and rejects blank or whitespace-only values as well as sectors that do not match the selected location.
 */
export function validateQuarterFields(
  input: QuarterFieldValidationInput,
  toastr?: ToastrLike
): QuarterFieldValidationResult {
  const locId = trimString(input.loc_id);
  if (!locId) {
    return failValidation('Please select location.', toastr);
  }

  const secId = trimString(input.sec_id);
  if (!secId) {
    return failValidation('Please select sector.', toastr);
  }

  if (Array.isArray(input.sectors) && input.sectors.length > 0) {
    const matchesSelectedLocation = input.sectors.some((sector) => {
      if (trimString(sector?.id) !== secId) {
        return false;
      }
      const sectorLocationId = trimString(sector?.locationId);
      return !sectorLocationId || sectorLocationId === locId;
    });

    if (!matchesSelectedLocation) {
      return failValidation('Please select a valid sector for the chosen location.', toastr);
    }
  }

  const quarterType = trimString(input.qrtr_type);
  if (!quarterType) {
    return failValidation('Please select quarter type.', toastr);
  }

  const trimmedQuarterNo = trimString(input.qrtr_no);
  if (!trimmedQuarterNo) {
    return failValidation('Please type quarter number.', toastr);
  }

  return { valid: true, trimmedQuarterNo };
}

export interface DobValidationResult {
  valid: boolean;
  message?: string;
  trimmedDob: string;
}

/**
 * Validates Date of Birth (YYYY-MM-DD), enforcing non-future calendar dates and optional required checks.
 */
export function validateDobValue(
  rawDob: unknown,
  required: boolean = false,
  toastr?: ToastrLike
): DobValidationResult {
  const trimmedDob = trimString(rawDob);
  if (!trimmedDob) {
    if (required) {
      const msg = 'Please select Date of Birth.';
      if (toastr) toastr.warning(msg, 'Warning', { disableTimeOut: false });
      return { valid: false, message: msg, trimmedDob: '' };
    }
    return { valid: true, trimmedDob: '' };
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmedDob);
  if (!match) {
    const msg = 'Please enter a valid Date of Birth.';
    if (toastr) toastr.warning(msg, 'Warning', { disableTimeOut: false });
    return { valid: false, message: msg, trimmedDob: '' };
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
    const msg = 'Please enter a valid Date of Birth.';
    if (toastr) toastr.warning(msg, 'Warning', { disableTimeOut: false });
    return { valid: false, message: msg, trimmedDob: '' };
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  if (trimmedDob > todayIso) {
    const msg = 'Date of Birth cannot be in the future.';
    if (toastr) toastr.warning(msg, 'Warning', { disableTimeOut: false });
    return { valid: false, message: msg, trimmedDob: '' };
  }

  return { valid: true, trimmedDob };
}
