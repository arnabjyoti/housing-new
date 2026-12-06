import {
  AadhaarDuplicateGroup,
  QuarterDuplicateGroup,
  filterAadhaarDuplicateGroups,
  filterQuarterDuplicateGroups,
  findLocalQuarterDuplicate,
  formatQuarterSourceLabel,
  filterMissingAadhaarItems,
  MissingAadhaarItem
} from './quarter-duplicates';

describe('quarter-duplicates helpers', () => {
  const sampleQuarterGroups: QuarterDuplicateGroup[] = [
    {
      key: '1||22||TYPE II||53',
      loc_id: '1',
      sec_id: '22',
      location_name: 'ITANAGAR',
      sctor_name: 'MOWB-II',
      qrtr_type: 'TYPE II',
      qrtr_no: '53',
      count: 2,
      hasExactMatch: true,
      matchType: 'exact',
      hasCrossTable: true,
      records: [
        {
          table_from: 'data1',
          sourceLabel: 'Quarter Master (quarters)',
          id: 1482,
          loc_id: '1',
          sec_id: '22',
          location_name: 'ITANAGAR',
          sctor_name: 'MOWB-II',
          qrtr_type: 'TYPE II',
          qrtr_no: '53',
          allottee_name: 'Santi Ram Tapa',
          dept_name: 'UD',
          designation: 'JE',
          hasExtraSpaces: false
        },
        {
          table_from: 'data2',
          sourceLabel: 'Renewal Approved (quarterAllotments)',
          id: 11,
          loc_id: '1',
          sec_id: '22',
          location_name: 'ITANAGAR',
          sctor_name: 'MOWB-II',
          qrtr_type: 'TYPE II',
          qrtr_no: '53',
          allottee_name: 'Shri Santi Ram Thapa',
          dept_name: 'UD',
          designation: 'AE',
          hasExtraSpaces: false
        }
      ]
    },
    {
      key: '2||5||TYPE II||1',
      loc_id: '2',
      sec_id: '5',
      location_name: 'NAHARLAGUN',
      sctor_name: 'POLO-COLONY',
      qrtr_type: 'TYPE II',
      qrtr_no: '1',
      count: 2,
      hasExactMatch: false,
      matchType: 'spacing_or_case',
      hasCrossTable: false,
      records: [
        {
          table_from: 'data1',
          sourceLabel: 'Quarter Master (quarters)',
          id: 28,
          loc_id: '2',
          sec_id: '5',
          location_name: 'NAHARLAGUN',
          sctor_name: 'POLO-COLONY',
          qrtr_type: 'TYPE II',
          qrtr_no: '1',
          allottee_name: 'Smti Talo Onya',
          dept_name: 'PWD',
          designation: 'UDC',
          hasExtraSpaces: false
        },
        {
          table_from: 'data1',
          sourceLabel: 'Quarter Master (quarters)',
          id: 3451,
          loc_id: '2',
          sec_id: '5',
          location_name: 'NAHARLAGUN',
          sctor_name: 'POLO-COLONY',
          qrtr_type: 'TYPE II',
          qrtr_no: ' 1',
          allottee_name: 'Smti Rina Tesia',
          dept_name: 'PWD',
          designation: 'LDC',
          hasExtraSpaces: true
        }
      ]
    }
  ];

  const sampleAadhaarGroups: AadhaarDuplicateGroup[] = [
    {
      aadhaar_number: '111122223333',
      count: 2,
      scope: 'cross_table',
      records: [
        {
          source: 'users',
          table_from: 'users',
          sourceLabel: 'Users (users)',
          id: 10,
          name: 'John Doe',
          email: 'john@example.com',
          phone_no: '9999999999',
          qrtr_no: '-',
          qrtr_type: '-',
          location_name: '-',
          sctor_name: '-'
        },
        {
          source: 'quarters',
          table_from: 'data1',
          sourceLabel: 'Quarter Master (quarters)',
          id: 25,
          name: 'John Doe',
          email: '-',
          phone_no: '-',
          qrtr_no: '12',
          qrtr_type: 'TYPE II',
          location_name: 'ITANAGAR',
          sctor_name: 'MOWB-II'
        }
      ]
    }
  ];

  it('filters quarter duplicate groups by match mode and search text', () => {
    expect(filterQuarterDuplicateGroups(sampleQuarterGroups, 'all', '').length).toBe(2);
    expect(filterQuarterDuplicateGroups(sampleQuarterGroups, 'exact', '').length).toBe(1);
    expect(filterQuarterDuplicateGroups(sampleQuarterGroups, 'spacing_or_case', '').length).toBe(1);
    expect(filterQuarterDuplicateGroups(sampleQuarterGroups, 'cross_table', '').length).toBe(1);

    const searchByAllottee = filterQuarterDuplicateGroups(sampleQuarterGroups, 'all', 'rina');
    expect(searchByAllottee.length).toBe(1);
    expect(searchByAllottee[0].records[1].id).toBe(3451);

    const searchById = filterQuarterDuplicateGroups(sampleQuarterGroups, 'all', '1482');
    expect(searchById.length).toBe(1);
    expect(searchById[0].location_name).toBe('ITANAGAR');
  });

  it('filters Aadhaar duplicate groups by scope and search text', () => {
    expect(filterAadhaarDuplicateGroups(sampleAadhaarGroups, 'all', '').length).toBe(1);
    expect(filterAadhaarDuplicateGroups(sampleAadhaarGroups, 'cross_table', '').length).toBe(1);
    expect(filterAadhaarDuplicateGroups(sampleAadhaarGroups, 'users', '').length).toBe(0);

    expect(filterAadhaarDuplicateGroups(sampleAadhaarGroups, 'all', '2222').length).toBe(1);
    expect(filterAadhaarDuplicateGroups(sampleAadhaarGroups, 'all', 'itanagar').length).toBe(1);
    expect(filterAadhaarDuplicateGroups(sampleAadhaarGroups, 'all', 'nomatch').length).toBe(0);
  });

  it('findLocalQuarterDuplicate detects exact and whitespace/case duplicates across all 3 sources and ignores excluded row', () => {
    const mergedData = [
      { table_from: 'data1', id: 28, loc_id: 2, sec_id: 5, qrtr_type: 'TYPE II', qrtr_no: ' 1', allottee_name: 'Talo Onya' },
      { table_from: 'data2', id: 11, loc_id: 1, sec_id: 22, qrtr_type: 'TYPE II', qrtr_no: '53', allottee_name: 'Santi Ram' },
      { table_from: 'data3', id: 77, loc_id: 3, sec_id: 8, qrtr_type: 'TYPE III', qrtr_no: '9', allottee_name: 'Fresh User' }
    ];

    const matchWithSpaces = findLocalQuarterDuplicate(mergedData, {
      loc_id: '2',
      sec_id: 5,
      qrtr_type: 'type ii',
      qrtr_no: '1  '
    });
    expect(matchWithSpaces).toBeTruthy();
    expect(matchWithSpaces.table_from).toBe('data1');
    expect(matchWithSpaces.id).toBe(28);

    const matchData2 = findLocalQuarterDuplicate(mergedData, {
      loc_id: 1,
      sec_id: 22,
      qrtr_type: 'TYPE II',
      qrtr_no: '53'
    });
    expect(matchData2).toBeTruthy();
    expect(matchData2.table_from).toBe('data2');

    const excludedSameRow = findLocalQuarterDuplicate(mergedData, {
      loc_id: 2,
      sec_id: 5,
      qrtr_type: 'TYPE II',
      qrtr_no: '1',
      excludeTable: 'data1',
      excludeId: 28
    });
    expect(excludedSameRow).toBeNull();

    expect(findLocalQuarterDuplicate(mergedData, {
      loc_id: 1,
      sec_id: '',
      qrtr_type: 'TYPE II',
      qrtr_no: '53'
    })).toBeNull();
  });

  it('formatQuarterSourceLabel maps internal source codes to readable names', () => {
    expect(formatQuarterSourceLabel('data1')).toBe('Quarter Master');
    expect(formatQuarterSourceLabel('data2')).toBe('Quarter Renewal');
    expect(formatQuarterSourceLabel('data3')).toBe('Fresh Application');
    expect(formatQuarterSourceLabel('users')).toBe('User Account');
  });

  it('filterMissingAadhaarItems filters by source, location, and search text', () => {
    const items: MissingAadhaarItem[] = [
      {
        table_from: 'data1',
        sourceLabel: 'Quarter Master',
        id: 10,
        userId: null,
        loc_id: '1',
        sec_id: '2',
        location_name: 'ITANAGAR',
        sctor_name: 'MOWB-II',
        qrtr_type: 'TYPE II',
        qrtr_no: '53',
        allottee_name: 'Santi Ram',
        dept_name: 'UD',
        designation: 'JE',
        hasExtraSpaces: false,
        canInsertAadhaar: true
      },
      {
        table_from: 'data3',
        sourceLabel: 'Fresh Application',
        id: 77,
        userId: 50,
        loc_id: '2',
        sec_id: '5',
        location_name: 'NAHARLAGUN',
        sctor_name: 'POLO-COLONY',
        qrtr_type: 'TYPE III',
        qrtr_no: '12',
        allottee_name: 'Fresh Applicant',
        dept_name: 'PWD',
        designation: 'AE',
        hasExtraSpaces: false,
        canInsertAadhaar: true
      }
    ];

    expect(filterMissingAadhaarItems(items, 'all', '', '').length).toBe(2);
    expect(filterMissingAadhaarItems(items, 'data3', '', '').length).toBe(1);
    expect(filterMissingAadhaarItems(items, 'all', '1', '').length).toBe(1);
    expect(filterMissingAadhaarItems(items, 'all', '', 'santi').length).toBe(1);
    expect(filterMissingAadhaarItems(items, 'all', '', '77')[0].table_from).toBe('data3');
  });
});
