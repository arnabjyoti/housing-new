import { isBlankValue, trimString, validateDobValue, validateQuarterFields } from './quarter-validation';

describe('quarter-validation', () => {
  let toastrSpy: { warning: jasmine.Spy };

  beforeEach(() => {
    toastrSpy = { warning: jasmine.createSpy('warning') };
  });

  it('detects null, undefined, empty, and whitespace-only values as blank', () => {
    expect(isBlankValue(null)).toBeTrue();
    expect(isBlankValue(undefined)).toBeTrue();
    expect(isBlankValue('')).toBeTrue();
    expect(isBlankValue('   \t\n ')).toBeTrue();
    expect(isBlankValue(0)).toBeFalse();
    expect(isBlankValue('QTR-12')).toBeFalse();
  });

  it('trims strings safely', () => {
    expect(trimString(null)).toBe('');
    expect(trimString(undefined)).toBe('');
    expect(trimString('  A-101  ')).toBe('A-101');
  });

  it('fails when location is blank or whitespace-only', () => {
    const result = validateQuarterFields(
      { loc_id: '   ', sec_id: '2', qrtr_type: 'TYPE II', qrtr_no: '101' },
      toastrSpy
    );
    expect(result.valid).toBeFalse();
    expect(result.message).toBe('Please select location.');
    expect(toastrSpy.warning).toHaveBeenCalledWith('Please select location.', 'Warning', { disableTimeOut: false });
  });

  it('fails when sector is blank', () => {
    const result = validateQuarterFields(
      { loc_id: '1', sec_id: '', qrtr_type: 'TYPE II', qrtr_no: '101' },
      toastrSpy
    );
    expect(result.valid).toBeFalse();
    expect(result.message).toBe('Please select sector.');
  });

  it('fails when sector does not belong to selected location', () => {
    const result = validateQuarterFields(
      {
        loc_id: '1',
        sec_id: '99',
        qrtr_type: 'TYPE II',
        qrtr_no: '101',
        sectors: [
          { id: 10, locationId: 1 },
          { id: 99, locationId: 2 }
        ]
      },
      toastrSpy
    );
    expect(result.valid).toBeFalse();
    expect(result.message).toBe('Please select a valid sector for the chosen location.');
  });

  it('fails when quarter type is blank or whitespace-only', () => {
    const result = validateQuarterFields(
      { loc_id: '1', sec_id: '10', qrtr_type: '   ', qrtr_no: '101' },
      toastrSpy
    );
    expect(result.valid).toBeFalse();
    expect(result.message).toBe('Please select quarter type.');
  });

  it('fails when quarter number is blank or whitespace-only', () => {
    const result = validateQuarterFields(
      { loc_id: '1', sec_id: '10', qrtr_type: 'TYPE II', qrtr_no: '   ' },
      toastrSpy
    );
    expect(result.valid).toBeFalse();
    expect(result.message).toBe('Please type quarter number.');
  });

  it('passes and returns trimmed quarter number when all fields are valid', () => {
    const result = validateQuarterFields(
      {
        loc_id: 1,
        sec_id: 10,
        qrtr_type: 'TYPE II',
        qrtr_no: '  B-204  ',
        sectors: [{ id: 10, locationId: 1 }]
      },
      toastrSpy
    );
    expect(result).toEqual({ valid: true, trimmedQuarterNo: 'B-204' });
    expect(toastrSpy.warning).not.toHaveBeenCalled();
  });

  it('validates Date of Birth formatting, required mode, and rejects future dates', () => {
    expect(validateDobValue('', false, toastrSpy)).toEqual({ valid: true, trimmedDob: '' });
    expect(validateDobValue('', true, toastrSpy).valid).toBeFalse();
    expect(validateDobValue('1990-04-15', true, toastrSpy)).toEqual({ valid: true, trimmedDob: '1990-04-15' });
    expect(validateDobValue('2020-02-31', false, toastrSpy).valid).toBeFalse();

    const futureYear = new Date().getUTCFullYear() + 2;
    expect(validateDobValue(`${futureYear}-01-01`, false, toastrSpy).valid).toBeFalse();
  });
});
