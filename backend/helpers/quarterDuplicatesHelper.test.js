'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildAadhaarDuplicateReport,
  buildQuarterDuplicateReport,
  normalizeQuarterIdentity,
  findQuarterDuplicate,
  buildMissingAadhaarReport,
  saveQuarterAadhaar
} = require('./quarterDuplicatesHelper');

test('buildAadhaarDuplicateReport detects intra-table and cross-table Aadhaar duplicates while ignoring blanks', () => {
  const report = buildAadhaarDuplicateReport({
    usersRows: [
      { id: 1, f_name: 'Alice', l_name: 'One', email: 'a@example.com', phone_no: '9999999991', aadhaar_number: '111122223333' },
      { id: 2, f_name: 'Bob', l_name: 'Two', email: 'b@example.com', phone_no: '9999999992', aadhaar_number: '111122223333' },
      { id: 3, f_name: 'Carol', l_name: 'Three', email: 'c@example.com', phone_no: '9999999993', aadhaar_number: '444455556666' },
      { id: 4, f_name: 'Empty', l_name: 'User', email: 'e@example.com', phone_no: '9999999994', aadhaar_number: '   ' },
      { id: 5, f_name: 'Null', l_name: 'User', email: 'n@example.com', phone_no: '9999999995', aadhaar_number: null }
    ],
    quarterRows: [
      {
        id: 101,
        allottee_name: 'Carol Quarter',
        aadhaar_number: ' 444455556666 ',
        qrtr_no: '12',
        qrtr_type: 'TYPE II',
        'location.loc_name': 'ITANAGAR',
        'sector.sctr_name': 'A-SECTOR'
      },
      {
        id: 102,
        allottee_name: 'Dan Quarter A',
        aadhaar_number: '777788889999',
        qrtr_no: '15',
        qrtr_type: 'TYPE III',
        'location.loc_name': 'NAHARLAGUN',
        'sector.sctr_name': 'POLO-COLONY'
      },
      {
        id: 103,
        allottee_name: 'Dan Quarter B',
        aadhaar_number: '777788889999',
        qrtr_no: '16',
        qrtr_type: 'TYPE III',
        'location.loc_name': 'NAHARLAGUN',
        'sector.sctr_name': 'POLO-COLONY'
      },
      {
        id: 104,
        allottee_name: 'Legacy Blank',
        aadhaar_number: null,
        qrtr_no: '17',
        qrtr_type: 'TYPE III'
      }
    ]
  });

  assert.equal(report.groupCount, 3);
  assert.equal(report.rowCount, 6);
  assert.equal(report.usersOnlyGroups, 1);
  assert.equal(report.quartersOnlyGroups, 1);
  assert.equal(report.crossTableGroups, 1);

  const scopesByAadhaar = Object.fromEntries(
    report.groups.map((group) => [group.aadhaar_number, group])
  );
  assert.equal(scopesByAadhaar['111122223333'].scope, 'users');
  assert.equal(scopesByAadhaar['111122223333'].count, 2);
  assert.equal(scopesByAadhaar['777788889999'].scope, 'quarters');
  assert.equal(scopesByAadhaar['777788889999'].count, 2);
  assert.equal(scopesByAadhaar['444455556666'].scope, 'cross_table');
  assert.equal(scopesByAadhaar['444455556666'].records.length, 2);
});

test('buildQuarterDuplicateReport separates exact duplicates from whitespace/case duplicates and excludes blank keys', () => {
  const report = buildQuarterDuplicateReport({
    quarterRows: [
      {
        id: 1482,
        allottee_name: 'Santi Ram Tapa',
        designation: 'JE',
        locationId: 1,
        sectorId: 22,
        qrtr_type: 'TYPE II',
        qrtr_no: '53',
        'location.loc_name': 'ITANAGAR',
        'sector.sctr_name': 'MOWB-II',
        'department.dept_name': 'UD'
      },
      {
        id: 28,
        allottee_name: 'Smti Talo Onya',
        designation: 'UDC',
        locationId: 2,
        sectorId: 5,
        qrtr_type: 'TYPE II',
        qrtr_no: '1',
        'location.loc_name': 'NAHARLAGUN',
        'sector.sctr_name': 'POLO-COLONY',
        'department.dept_name': 'PWD'
      },
      {
        id: 3451,
        allottee_name: 'Smti Rina Tesia',
        designation: 'LDC',
        locationId: 2,
        sectorId: 5,
        qrtr_type: 'type ii',
        qrtr_no: '  1',
        'location.loc_name': 'NAHARLAGUN',
        'sector.sctr_name': 'POLO-COLONY',
        'department.dept_name': 'PWD'
      },
      {
        id: 999,
        allottee_name: 'Blank Quarter No',
        locationId: 2,
        sectorId: 5,
        qrtr_type: 'TYPE II',
        qrtr_no: '   '
      }
    ],
    allotmentRows: [
      {
        id: 11,
        locationId: 1,
        sectorId: 22,
        qrtr_type: 'TYPE II',
        qrtr_no: '53',
        loc_name: 'ITANAGAR',
        sctr_name: 'MOWB-II',
        'user.f_name': 'Shri Santi Ram',
        'user.l_name': 'Thapa',
        'user.designation': 'AE',
        'user.department.dept_name': 'UD'
      }
    ],
    applicationRows: [
      {
        id: 501,
        locationId: 1,
        sectorId: 22,
        qrtr_type: 'TYPE II',
        qrtr_no: '99',
        loc_name: 'ITANAGAR',
        sctr_name: 'MOWB-II',
        'user.f_name': 'Unique',
        'user.l_name': 'Allottee',
        'user.designation': 'EE',
        'user.department.dept_name': 'UD'
      }
    ]
  });

  assert.equal(report.totalActiveRows, 6);
  assert.equal(report.blankKeyRowCount, 1);
  assert.equal(report.groupCount, 2);
  assert.equal(report.rowCount, 4);
  assert.equal(report.exactGroupCount, 1);
  assert.equal(report.exactRowCount, 2);
  assert.equal(report.spacingOrCaseGroupCount, 1);
  assert.equal(report.crossTableGroupCount, 1);

  const exactGroup = report.groups.find((g) => g.hasExactMatch);
  assert.ok(exactGroup);
  assert.equal(exactGroup.qrtr_no, '53');
  assert.equal(exactGroup.hasCrossTable, true);
  assert.equal(exactGroup.records.map((r) => r.table_from).join(','), 'data1,data2');

  const spacingGroup = report.groups.find((g) => !g.hasExactMatch);
  assert.ok(spacingGroup);
  assert.equal(spacingGroup.qrtr_no, '1');
  assert.equal(spacingGroup.records[1].hasExtraSpaces, true);
  assert.equal(spacingGroup.records[1].qrtr_no, '  1');
});

test('normalizeQuarterIdentity trims and uppercases quarter identity fields safely', () => {
  assert.deepEqual(
    normalizeQuarterIdentity({
      loc_id: ' 2 ',
      sec_id: 5,
      qrtr_type: ' type ii ',
      qrtr_no: '   14 '
    }),
    {
      locId: '2',
      secId: '5',
      qrtrType: 'type ii',
      qrtrNo: '14',
      normalizedType: 'TYPE II',
      normalizedQrtrNo: '14'
    }
  );
});

test('findQuarterDuplicate checks all 3 tables with normalization and honors excludeTable/excludeId', async () => {
  const makeMockModels = ({ q = null, qa = null, app = null } = {}) => ({
    quarter: {
      findOne: async () => q
    },
    quarterAllotment: {
      findOne: async () => qa
    },
    application: {
      findOne: async () => app
    }
  });

  const fromData2 = await findQuarterDuplicate(
    makeMockModels({ qa: { id: 11, qrtr_no: '53', qrtr_type: 'TYPE II' } }),
    { loc_id: 1, sec_id: 22, qrtr_type: ' type ii ', qrtr_no: '  53 ' }
  );
  assert.equal(fromData2.exists, true);
  assert.equal(fromData2.duplicateIn, 'data2');
  assert.equal(fromData2.record.id, 11);

  const fromData3 = await findQuarterDuplicate(
    makeMockModels({ app: { id: 99, qrtr_no: '7', qrtr_type: 'TYPE III' } }),
    { loc_id: 1, sec_id: 22, qrtr_type: 'TYPE III', qrtr_no: ' 7 ' }
  );
  assert.equal(fromData3.exists, true);
  assert.equal(fromData3.duplicateIn, 'data3');

  let capturedQuarterWhere = null;
  await findQuarterDuplicate(
    {
      quarter: {
        findOne: async ({ where }) => {
          capturedQuarterWhere = where;
          return null;
        }
      },
      quarterAllotment: { findOne: async () => null },
      application: { findOne: async () => null }
    },
    { loc_id: 1, sec_id: 22, qrtr_type: 'TYPE II', qrtr_no: '53', excludeTable: 'data1', excludeId: 1482 }
  );
  assert.ok(capturedQuarterWhere.id);

  // Passing the return object of normalizeQuarterIdentity directly must work identically
  const identity = normalizeQuarterIdentity({
    loc_id: '1',
    sec_id: '22',
    qrtr_type: ' type ii ',
    qrtr_no: '  53 '
  });
  const fromIdentity = await findQuarterDuplicate(
    makeMockModels({ qa: { id: 11, qrtr_no: '53', qrtr_type: 'TYPE II' } }),
    identity
  );
  assert.equal(fromIdentity.exists, true);
  assert.equal(fromIdentity.duplicateIn, 'data2');
});

test('buildMissingAadhaarReport collects active records without Aadhaar across all 3 sources', () => {
  const report = buildMissingAadhaarReport({
    quarterRows: [
      {
        id: 1,
        allottee_name: 'Missing Qtr',
        aadhaar_number: null,
        locationId: 1,
        sectorId: 2,
        qrtr_type: 'TYPE II',
        qrtr_no: '10',
        'location.loc_name': 'ITANAGAR',
        'sector.sctr_name': 'MOWB-II',
        'department.dept_name': 'UD'
      },
      {
        id: 2,
        allottee_name: 'Has Aadhaar Qtr',
        aadhaar_number: '123412341234',
        locationId: 1,
        sectorId: 2,
        qrtr_type: 'TYPE II',
        qrtr_no: '11'
      }
    ],
    allotmentRows: [
      {
        id: 5,
        userId: 40,
        locationId: 1,
        sectorId: 2,
        qrtr_type: 'TYPE II',
        qrtr_no: '53',
        loc_name: 'ITANAGAR',
        sctr_name: 'MOWB-II',
        'user.f_name': 'Renewal',
        'user.l_name': 'User',
        'user.aadhaar_number': ''
      }
    ],
    applicationRows: [
      {
        id: 8,
        userId: 50,
        locationId: 2,
        sectorId: 5,
        qrtr_type: 'TYPE III',
        qrtr_no: '22',
        loc_name: 'NAHARLAGUN',
        sctr_name: 'POLO-COLONY',
        'user.f_name': 'Fresh',
        'user.l_name': 'User',
        'user.aadhaar_number': null
      },
      {
        id: 9,
        userId: 51,
        locationId: 2,
        sectorId: 5,
        qrtr_type: 'TYPE III',
        qrtr_no: '23',
        'user.aadhaar_number': '999988887777'
      }
    ]
  });

  assert.equal(report.totalCount, 3);
  assert.equal(report.quarterMasterCount, 1);
  assert.equal(report.quarterRenewalCount, 1);
  assert.equal(report.freshApplicationCount, 1);
  assert.equal(report.items[0].sourceLabel, 'Quarter Master');
  assert.equal(report.items[1].userId, 40);
  assert.equal(report.items[2].sourceLabel, 'Fresh Application');
});

test('saveQuarterAadhaar validates 12 digits, blocks duplicate Aadhaar across tables, and saves cleanly', async () => {
  const invalidRes = await saveQuarterAadhaar({}, async () => ({ exists: false }), {
    table_from: 'data1',
    id: 1,
    aadhaar_number: '12345'
  });
  assert.equal(invalidRes.httpStatus, 400);
  assert.equal(invalidRes.status, false);

  const dupRes = await saveQuarterAadhaar(
    {
      quarter: { findOne: async () => ({ id: 10, qrtr_no: '5' }) }
    },
    async () => ({
      exists: true,
      existingUser: { id: 99, email: 'x@test.com' },
      existingQuarter: null
    }),
    { table_from: 'data1', id: 10, aadhaar_number: '111122223333' }
  );
  assert.equal(dupRes.httpStatus, 400);
  assert.match(dupRes.message, /User Account \(ID 99\)/);

  const missingDocRes = await saveQuarterAadhaar(
    {
      quarter: { findOne: async () => ({ id: 10, qrtr_no: '5', aadhaar_doc: null }) }
    },
    async () => ({ exists: false }),
    { table_from: 'data1', id: 10, aadhaar_number: '555566667777' }
  );
  assert.equal(missingDocRes.httpStatus, 400);
  assert.match(missingDocRes.message, /Aadhaar Card document is required/);

  let updatedQuarterArgs = null;
  const okQuarterRes = await saveQuarterAadhaar(
    {
      quarter: {
        findOne: async () => ({ id: 10, qrtr_no: '5', aadhaar_doc: 'existing_aadhaar.pdf' }),
        update: async (values, opts) => {
          updatedQuarterArgs = { values, opts };
          return [1];
        }
      }
    },
    async (_aadhaar, opts) => {
      assert.equal(opts.excludeQuarterId, 10);
      return { exists: false };
    },
    { table_from: 'data1', id: 10, aadhaar_number: ' 555566667777 ' }
  );
  assert.equal(okQuarterRes.httpStatus, 200);
  assert.equal(okQuarterRes.status, true);
  assert.equal(updatedQuarterArgs.values.aadhaar_number, '555566667777');

  let updatedUserArgs = null;
  const okAppRes = await saveQuarterAadhaar(
    {
      application: { findOne: async () => ({ id: 8, userId: 50 }) },
      users: {
        findOne: async () => ({ id: 50, adhar: 'existing_user_aadhaar.jpg' }),
        update: async (values, opts) => {
          updatedUserArgs = { values, opts };
          return [1];
        }
      }
    },
    async (_aadhaar, opts) => {
      assert.equal(opts.excludeUserId, 50);
      return { exists: false };
    },
    { table_from: 'data3', id: 8, aadhaar_number: '666677778888' }
  );
  assert.equal(okAppRes.httpStatus, 200);
  assert.equal(updatedUserArgs.opts.where.id, 50);

  let updatedQuarterWithDoc = null;
  const okQuarterDocRes = await saveQuarterAadhaar(
    {
      quarter: {
        findOne: async () => ({ id: 12, qrtr_no: '9' }),
        update: async (values) => {
          updatedQuarterWithDoc = values;
          return [1];
        }
      }
    },
    async () => ({ exists: false }),
    {
      table_from: 'data1',
      id: 12,
      aadhaar_number: '777788889999',
      aadhaarDocFilename: '1700000_aadhaar.pdf'
    }
  );
  assert.equal(okQuarterDocRes.httpStatus, 200);
  assert.equal(okQuarterDocRes.aadhaar_doc, '1700000_aadhaar.pdf');
  assert.equal(updatedQuarterWithDoc.aadhaar_doc, '1700000_aadhaar.pdf');

  let updatedUserWithDoc = null;
  let movedArgs = null;
  const okRenewalDocRes = await saveQuarterAadhaar(
    {
      quarterAllotment: { findOne: async () => ({ id: 15, userId: 75 }) },
      users: {
        update: async (values) => {
          updatedUserWithDoc = values;
          return [1];
        }
      }
    },
    async () => ({ exists: false }),
    {
      table_from: 'data2',
      id: 15,
      aadhaar_number: '888899990000',
      aadhaarDocFilename: 'temp_aadhaar.jpg',
      prepareUserAadhaarDoc: async (userId, filename) => {
        movedArgs = { userId, filename };
        return 'moved_aadhaar.jpg';
      }
    }
  );
  assert.equal(okRenewalDocRes.httpStatus, 200);
  assert.deepEqual(movedArgs, { userId: 75, filename: 'temp_aadhaar.jpg' });
  assert.equal(okRenewalDocRes.adhar, 'moved_aadhaar.jpg');
  assert.equal(updatedUserWithDoc.adhar, 'moved_aadhaar.jpg');
});

