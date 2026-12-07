export interface AadhaarDuplicateRecord {
  source: 'users' | 'quarters';
  table_from: 'users' | 'data1';
  sourceLabel: string;
  id: number;
  name: string;
  email: string;
  phone_no: string;
  qrtr_no: string;
  qrtr_type: string;
  location_name: string;
  sctor_name: string;
}

export interface AadhaarDuplicateGroup {
  aadhaar_number: string;
  count: number;
  scope: 'users' | 'quarters' | 'cross_table';
  records: AadhaarDuplicateRecord[];
}

export interface AadhaarDuplicateSummary {
  groupCount: number;
  rowCount: number;
  usersOnlyGroups: number;
  quartersOnlyGroups: number;
  crossTableGroups: number;
  groups: AadhaarDuplicateGroup[];
}

export interface QuarterDuplicateRecord {
  table_from: 'data1' | 'data2' | 'data3';
  sourceLabel: string;
  id: number;
  loc_id: string;
  sec_id: string;
  location_name: string;
  sctor_name: string;
  qrtr_type: string;
  qrtr_no: string;
  allottee_name: string;
  dept_name: string;
  designation: string;
  hasExtraSpaces: boolean;
}

export interface QuarterDuplicateGroup {
  key: string;
  loc_id: string;
  sec_id: string;
  location_name: string;
  sctor_name: string;
  qrtr_type: string;
  qrtr_no: string;
  count: number;
  hasExactMatch: boolean;
  matchType: 'exact' | 'spacing_or_case';
  hasCrossTable: boolean;
  records: QuarterDuplicateRecord[];
}

export interface QuarterDuplicateSummary {
  totalActiveRows: number;
  blankKeyRowCount: number;
  groupCount: number;
  rowCount: number;
  exactGroupCount: number;
  exactRowCount: number;
  spacingOrCaseGroupCount: number;
  crossTableGroupCount: number;
  groups: QuarterDuplicateGroup[];
}

export interface MissingAadhaarItem extends QuarterDuplicateRecord {
  userId: number | null;
  canInsertAadhaar: boolean;
  hasAadhaarDoc?: boolean;
}

export interface MissingAadhaarSummary {
  totalCount: number;
  quarterMasterCount: number;
  quarterRenewalCount: number;
  freshApplicationCount: number;
  items: MissingAadhaarItem[];
}

export interface QuarterDuplicateReport {
  aadhaar: AadhaarDuplicateSummary;
  quarter: QuarterDuplicateSummary;
  missingAadhaar: MissingAadhaarSummary;
}

export type QuarterDuplicateFilterMode = 'all' | 'exact' | 'spacing_or_case' | 'cross_table';
export type AadhaarDuplicateScopeFilter = 'all' | 'users' | 'quarters' | 'cross_table';
export type MissingAadhaarSourceFilter = 'all' | 'data1' | 'data2' | 'data3';

const QUARTER_SOURCE_LABELS: Record<string, string> = {
  data1: 'Quarter Master',
  data2: 'Quarter Renewal',
  data3: 'Fresh Application',
  users: 'User Account'
};

export function formatQuarterSourceLabel(tableFrom?: string | null, sourceLabel?: string | null): string {
  const key = String(tableFrom || '').trim();
  if (key && QUARTER_SOURCE_LABELS[key]) {
    return QUARTER_SOURCE_LABELS[key];
  }
  return String(sourceLabel || key || 'Quarter Record');
}

export function createEmptyQuarterDuplicateReport(): QuarterDuplicateReport {
  return {
    aadhaar: {
      groupCount: 0,
      rowCount: 0,
      usersOnlyGroups: 0,
      quartersOnlyGroups: 0,
      crossTableGroups: 0,
      groups: []
    },
    quarter: {
      totalActiveRows: 0,
      blankKeyRowCount: 0,
      groupCount: 0,
      rowCount: 0,
      exactGroupCount: 0,
      exactRowCount: 0,
      spacingOrCaseGroupCount: 0,
      crossTableGroupCount: 0,
      groups: []
    },
    missingAadhaar: {
      totalCount: 0,
      quarterMasterCount: 0,
      quarterRenewalCount: 0,
      freshApplicationCount: 0,
      items: []
    }
  };
}

/**
 * Filters duplicate quarter groups by match category and free-text query.
 */
export function filterQuarterDuplicateGroups(
  groups: QuarterDuplicateGroup[] = [],
  mode: QuarterDuplicateFilterMode = 'all',
  searchTerm: string = ''
): QuarterDuplicateGroup[] {
  const term = (searchTerm || '').trim().toLowerCase();

  return (groups || []).filter((group) => {
    if (mode === 'exact' && !group.hasExactMatch) return false;
    if (mode === 'spacing_or_case' && group.hasExactMatch) return false;
    if (mode === 'cross_table' && !group.hasCrossTable) return false;

    if (!term) return true;

    const groupFields = [
      group.location_name,
      group.sctor_name,
      group.qrtr_type,
      group.qrtr_no
    ].some((val) => String(val || '').toLowerCase().includes(term));

    if (groupFields) return true;

    return (group.records || []).some((rec) =>
      [rec.id, rec.table_from, rec.sourceLabel, rec.allottee_name, rec.dept_name, rec.designation, rec.qrtr_no]
        .some((val) => String(val || '').toLowerCase().includes(term))
    );
  });
}

/**
 * Filters duplicate Aadhaar groups by scope and free-text query.
 */
export function filterAadhaarDuplicateGroups(
  groups: AadhaarDuplicateGroup[] = [],
  scope: AadhaarDuplicateScopeFilter = 'all',
  searchTerm: string = ''
): AadhaarDuplicateGroup[] {
  const term = (searchTerm || '').trim().toLowerCase();

  return (groups || []).filter((group) => {
    if (scope !== 'all' && group.scope !== scope) return false;
    if (!term) return true;

    if (String(group.aadhaar_number || '').toLowerCase().includes(term)) return true;

    return (group.records || []).some((rec) =>
      [rec.id, rec.name, rec.email, rec.phone_no, rec.location_name, rec.sctor_name, rec.qrtr_no, rec.sourceLabel]
        .some((val) => String(val || '').toLowerCase().includes(term))
    );
  });
}

export interface LocalQuarterDuplicateQuery {
  loc_id?: unknown;
  sec_id?: unknown;
  qrtr_type?: unknown;
  qrtr_no?: unknown;
  excludeTable?: string | null;
  excludeId?: unknown;
}

/**
 * Finds an existing quarter across merged active records (data1/data2/data3) matching
 * normalized Location, Sector, Quarter Type, and Quarter No (trimmed and case-insensitive).
 */
export function findLocalQuarterDuplicate(
  mergedData: any[] = [],
  query: LocalQuarterDuplicateQuery = {}
): any | null {
  const locId = String(query.loc_id ?? '').trim();
  const secId = String(query.sec_id ?? '').trim();
  const qrtrType = String(query.qrtr_type ?? '').trim().toUpperCase();
  const qrtrNo = String(query.qrtr_no ?? '').trim().toUpperCase();

  if (!locId || !secId || !qrtrType || !qrtrNo) {
    return null;
  }

  const excludeTable = query.excludeTable ? String(query.excludeTable).trim() : '';
  const excludeId = query.excludeId !== undefined && query.excludeId !== null
    ? String(query.excludeId).trim()
    : '';

  return (mergedData || []).find((item) => {
    if (!item) return false;

    if (
      excludeTable &&
      excludeId &&
      String(item.table_from || '').trim() === excludeTable &&
      String(item.id ?? '').trim() === excludeId
    ) {
      return false;
    }

    const itemLocId = String(item.loc_id ?? '').trim();
    const itemSecId = String(item.sec_id ?? '').trim();
    const itemType = String(item.qrtr_type ?? '').trim().toUpperCase();
    const itemNo = String(item.qrtr_no ?? '').trim().toUpperCase();

    return itemLocId === locId && itemSecId === secId && itemType === qrtrType && itemNo === qrtrNo;
  }) || null;
}

/**
 * Filters active quarter records without Aadhaar by source, location ID, and free-text query.
 */
export function filterMissingAadhaarItems(
  items: MissingAadhaarItem[] = [],
  source: MissingAadhaarSourceFilter = 'all',
  locId: string = '',
  searchTerm: string = ''
): MissingAadhaarItem[] {
  const cleanLocId = String(locId || '').trim();
  const term = String(searchTerm || '').trim().toLowerCase();

  return (items || []).filter((item) => {
    if (source !== 'all' && item.table_from !== source) return false;
    if (cleanLocId && String(item.loc_id || '').trim() !== cleanLocId) return false;
    if (!term) return true;

    return [
      item.id,
      item.sourceLabel,
      item.allottee_name,
      item.location_name,
      item.sctor_name,
      item.qrtr_type,
      item.qrtr_no,
      item.dept_name,
      item.designation
    ].some((val) => String(val || '').toLowerCase().includes(term));
  });
}
