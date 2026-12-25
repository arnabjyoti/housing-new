'use strict';

const { Op, Sequelize } = require('sequelize');
const { normalizeAadhaar, isValidAadhaar } = require('./aadhaarHelper');

const SOURCE_LABELS = {
  users: 'User Account',
  data1: 'Quarter Master',
  data2: 'Quarter Renewal',
  data3: 'Fresh Application'
};

function safeString(value) {
  return value === null || value === undefined ? '' : String(value);
}

function cleanText(value) {
  return safeString(value).trim();
}

function formatUserFullName(firstName, lastName) {
  const full = `${cleanText(firstName)} ${cleanText(lastName)}`.trim();
  return full || '-';
}

function resolveId(row, keys) {
  for (const key of keys) {
    const val = cleanText(row?.[key]);
    if (val) return val;
  }
  return '';
}

function formatQuarterRecord(row, tableFrom, sourceLabel) {
  const locId = resolveId(row, ['locationId', 'loc_id', 'location.id']);
  const secId = resolveId(row, ['sectorId', 'sec_id', 'sector.id']);
  const locationName = cleanText(row.loc_name || row['location.loc_name'] || row.location_name) || '-';
  const sectorName = cleanText(row.sctor_name || row.sctr_name || row['sector.sctr_name']) || '-';
  const rawQrtrType = safeString(row.qrtr_type);
  const rawQrtrNo = safeString(row.qrtr_no);
  const allotteeName = tableFrom === 'data1'
    ? (cleanText(row.allottee_name) || '-')
    : formatUserFullName(row['user.f_name'], row['user.l_name']);

  const deptName = tableFrom === 'data1'
    ? (cleanText(row['department.dept_name'] || row.dept_name) || '-')
    : (cleanText(row['user.department.dept_name'] || row.dept_name) || '-');

  const designation = tableFrom === 'data1'
    ? (cleanText(row.designation) || '-')
    : (cleanText(row['user.designation'] || row.designation) || '-');

  return {
    table_from: tableFrom,
    sourceLabel,
    id: row.id,
    loc_id: locId,
    sec_id: secId,
    location_name: locationName,
    sctor_name: sectorName,
    qrtr_type: rawQrtrType,
    qrtr_no: rawQrtrNo,
    allottee_name: allotteeName,
    dept_name: deptName,
    designation,
    hasExtraSpaces: rawQrtrNo !== rawQrtrNo.trim()
  };
}

/**
 * Group duplicate Aadhaar numbers across `users` and active `quarters`.
 * Blank/null Aadhaar values are ignored.
 */
function buildAadhaarDuplicateReport({ usersRows = [], quarterRows = [] } = {}) {
  const byAadhaar = new Map();

  const appendRecord = (aadhaarRaw, record) => {
    const aadhaar = normalizeAadhaar(aadhaarRaw);
    if (!aadhaar) return;
    const list = byAadhaar.get(aadhaar) || [];
    list.push(record);
    byAadhaar.set(aadhaar, list);
  };

  for (const user of usersRows) {
    appendRecord(user.aadhaar_number, {
      source: 'users',
      table_from: 'users',
      sourceLabel: SOURCE_LABELS.users,
      id: user.id,
      name: formatUserFullName(user.f_name, user.l_name),
      email: cleanText(user.email) || '-',
      phone_no: cleanText(user.phone_no) || '-',
      qrtr_no: '-',
      qrtr_type: '-',
      location_name: '-',
      sctor_name: '-'
    });
  }

  for (const quarter of quarterRows) {
    appendRecord(quarter.aadhaar_number, {
      source: 'quarters',
      table_from: 'data1',
      sourceLabel: SOURCE_LABELS.data1,
      id: quarter.id,
      name: cleanText(quarter.allottee_name) || '-',
      email: '-',
      phone_no: '-',
      qrtr_no: cleanText(quarter.qrtr_no) || '-',
      qrtr_type: cleanText(quarter.qrtr_type) || '-',
      location_name: cleanText(quarter.loc_name || quarter['location.loc_name']) || '-',
      sctor_name: cleanText(quarter.sctr_name || quarter['sector.sctr_name']) || '-'
    });
  }

  const groups = [];
  let usersOnlyGroups = 0;
  let quartersOnlyGroups = 0;
  let crossTableGroups = 0;
  let rowCount = 0;

  for (const [aadhaar_number, records] of byAadhaar.entries()) {
    if (records.length < 2) continue;

    const sources = new Set(records.map((r) => r.source));
    let scope = 'users';
    if (sources.size > 1) {
      scope = 'cross_table';
      crossTableGroups += 1;
    } else if (sources.has('quarters')) {
      scope = 'quarters';
      quartersOnlyGroups += 1;
    } else {
      usersOnlyGroups += 1;
    }

    rowCount += records.length;
    groups.push({
      aadhaar_number,
      count: records.length,
      scope,
      records
    });
  }

  groups.sort((a, b) => (b.count - a.count) || a.aadhaar_number.localeCompare(b.aadhaar_number));

  return {
    groupCount: groups.length,
    rowCount,
    usersOnlyGroups,
    quartersOnlyGroups,
    crossTableGroups,
    groups
  };
}

/**
 * Group duplicate quarters sharing the same Location, Sector, Quarter Type, and Quarter No
 * across active rows from quarters (`data1`), quarterAllotments (`data2`), and applications (`data3`).
 */
function buildQuarterDuplicateReport({ quarterRows = [], allotmentRows = [], applicationRows = [] } = {}) {
  const normalizedRecords = [
    ...quarterRows.map((row) => formatQuarterRecord(row, 'data1', SOURCE_LABELS.data1)),
    ...allotmentRows.map((row) => formatQuarterRecord(row, 'data2', SOURCE_LABELS.data2)),
    ...applicationRows.map((row) => formatQuarterRecord(row, 'data3', SOURCE_LABELS.data3))
  ];

  const byNormalizedKey = new Map();
  let blankKeyRowCount = 0;

  for (const record of normalizedRecords) {
    const normType = record.qrtr_type.trim().toUpperCase();
    const normQrtrNo = record.qrtr_no.trim().toUpperCase();

    if (!record.loc_id || !record.sec_id || !normType || !normQrtrNo) {
      blankKeyRowCount += 1;
      continue;
    }

    const key = `${record.loc_id}||${record.sec_id}||${normType}||${normQrtrNo}`;
    const bucket = byNormalizedKey.get(key) || [];
    bucket.push(record);
    byNormalizedKey.set(key, bucket);
  }

  const groups = [];
  let rowCount = 0;
  let exactGroupCount = 0;
  let exactRowCount = 0;
  let spacingOrCaseGroupCount = 0;
  let crossTableGroupCount = 0;

  for (const [key, records] of byNormalizedKey.entries()) {
    if (records.length < 2) continue;

    const rawKeyCounts = new Map();
    for (const rec of records) {
      const rawKey = `${rec.loc_id}||${rec.sec_id}||${rec.qrtr_type}||${rec.qrtr_no}`;
      rawKeyCounts.set(rawKey, (rawKeyCounts.get(rawKey) || 0) + 1);
    }

    let exactRowsInGroup = 0;
    for (const count of rawKeyCounts.values()) {
      if (count > 1) {
        exactRowsInGroup += count;
      }
    }

    const hasExactMatch = exactRowsInGroup > 0;
    const hasCrossTable = new Set(records.map((r) => r.table_from)).size > 1;

    if (hasExactMatch) {
      exactGroupCount += 1;
      exactRowCount += exactRowsInGroup;
    } else {
      spacingOrCaseGroupCount += 1;
    }

    if (hasCrossTable) {
      crossTableGroupCount += 1;
    }

    rowCount += records.length;

    const first = records[0];
    groups.push({
      key,
      loc_id: first.loc_id,
      sec_id: first.sec_id,
      location_name: first.location_name,
      sctor_name: first.sctor_name,
      qrtr_type: first.qrtr_type.trim().toUpperCase(),
      qrtr_no: first.qrtr_no.trim(),
      count: records.length,
      hasExactMatch,
      matchType: hasExactMatch ? 'exact' : 'spacing_or_case',
      hasCrossTable,
      records
    });
  }

  groups.sort((a, b) => {
    if (a.hasExactMatch !== b.hasExactMatch) return a.hasExactMatch ? -1 : 1;
    return (
      a.location_name.localeCompare(b.location_name) ||
      a.sctor_name.localeCompare(b.sctor_name) ||
      a.qrtr_type.localeCompare(b.qrtr_type) ||
      a.qrtr_no.localeCompare(b.qrtr_no, undefined, { numeric: true })
    );
  });

  return {
    totalActiveRows: normalizedRecords.length,
    blankKeyRowCount,
    groupCount: groups.length,
    rowCount,
    exactGroupCount,
    exactRowCount,
    spacingOrCaseGroupCount,
    crossTableGroupCount,
    groups
  };
}

/**
 * Fetch active records from DB models and compute both Aadhaar and Quarter duplicate reports.
 */
async function fetchQuarterDuplicateReport(models) {
  const [usersRows, quarterRowsAll, allotmentRowsAll, applicationRowsAll, nonCurrentHistories] = await Promise.all([
    models.users.findAll({
      where: { aadhaar_number: { [Op.ne]: null } },
      attributes: ['id', 'f_name', 'l_name', 'email', 'phone_no', 'aadhaar_number'],
      raw: true
    }),
    models.quarter.findAll({
      where: { status: 1 },
      raw: true,
      include: [
        { model: models.sector, required: false, attributes: ['id', 'sctr_name'] },
        { model: models.location, required: false, attributes: ['id', 'loc_name'] },
        { model: models.department, required: false, attributes: ['id', 'dept_name'] }
      ]
    }),
    models.quarterAllotment.findAll({
      where: { status: 'Approved' },
      raw: true,
      include: [
        {
          model: models.users,
          required: false,
          attributes: ['id', 'f_name', 'l_name', 'designation', 'aadhaar_number', 'adhar'],
          include: [{ model: models.department, required: false, attributes: ['dept_name'] }]
        },
        { model: models.sector, required: false, attributes: ['id', 'sctr_name'] },
        { model: models.location, required: false, attributes: ['id', 'loc_name'] }
      ],
      attributes: [
        'id', 'userId', 'locationId', 'sectorId', 'qrtr_type', 'qrtr_no',
        [Sequelize.col('sector.sctr_name'), 'sctr_name'],
        [Sequelize.col('location.loc_name'), 'loc_name']
      ]
    }),
    models.application.findAll({
      where: {
        status: 'Allotted',
        [Op.or]: [{ is_deleted: 'No' }, { is_deleted: null }]
      },
      raw: true,
      include: [
        {
          model: models.users,
          required: false,
          attributes: ['id', 'f_name', 'l_name', 'designation', 'aadhaar_number', 'adhar'],
          include: [{ model: models.department, required: false, attributes: ['dept_name'] }]
        },
        { model: models.sector, required: false, attributes: ['id', 'sctr_name'] },
        { model: models.location, required: false, attributes: ['id', 'loc_name'] }
      ],
      attributes: [
        'id', 'userId', 'locationId', 'sectorId', 'qrtr_type', 'qrtr_no',
        [Sequelize.col('sector.sctr_name'), 'sctr_name'],
        [Sequelize.col('location.loc_name'), 'loc_name']
      ]
    }),
    models.quarterHistory && typeof models.quarterHistory.findAll === 'function'
      ? models.quarterHistory.findAll({
          where: { [Op.or]: [{ is_current: false }, { status: { [Op.ne]: '1' } }] },
          attributes: ['source_type', 'source_record_id'],
          raw: true
        })
      : Promise.resolve([])
  ]);

  const inactiveKeys = new Set(
    (nonCurrentHistories || []).map((h) => `${h.source_type}#${h.source_record_id}`)
  );

  const quarterRows = quarterRowsAll.filter((r) => !inactiveKeys.has(`data1#${r.id}`));
  const allotmentRows = allotmentRowsAll.filter((r) => !inactiveKeys.has(`data2#${r.id}`));
  const applicationRows = applicationRowsAll.filter((r) => !inactiveKeys.has(`data3#${r.id}`));

  return {
    aadhaar: buildAadhaarDuplicateReport({ usersRows, quarterRows }),
    quarter: buildQuarterDuplicateReport({ quarterRows, allotmentRows, applicationRows }),
    missingAadhaar: buildMissingAadhaarReport({ quarterRows, allotmentRows, applicationRows })
  };
}

/**
 * Build the list of active quarter records across Quarter Master (data1),
 * Quarter Renewal (data2), and Fresh Application (data3) that do not have an Aadhaar number.
 */
function buildMissingAadhaarReport({ quarterRows = [], allotmentRows = [], applicationRows = [] } = {}) {
  const items = [];
  let quarterMasterCount = 0;
  let quarterRenewalCount = 0;
  let freshApplicationCount = 0;

  for (const row of quarterRows) {
    if (normalizeAadhaar(row.aadhaar_number)) continue;
    quarterMasterCount += 1;
    items.push({
      ...formatQuarterRecord(row, 'data1', SOURCE_LABELS.data1),
      userId: null,
      canInsertAadhaar: true,
      hasAadhaarDoc: Boolean(cleanText(row.aadhaar_doc))
    });
  }

  for (const row of allotmentRows) {
    if (normalizeAadhaar(row['user.aadhaar_number'])) continue;
    quarterRenewalCount += 1;
    const userId = row.userId ?? row['user.id'] ?? null;
    items.push({
      ...formatQuarterRecord(row, 'data2', SOURCE_LABELS.data2),
      userId,
      canInsertAadhaar: Boolean(userId),
      hasAadhaarDoc: Boolean(cleanText(row['user.adhar']))
    });
  }

  for (const row of applicationRows) {
    if (normalizeAadhaar(row['user.aadhaar_number'])) continue;
    freshApplicationCount += 1;
    const userId = row.userId ?? row['user.id'] ?? null;
    items.push({
      ...formatQuarterRecord(row, 'data3', SOURCE_LABELS.data3),
      userId,
      canInsertAadhaar: Boolean(userId),
      hasAadhaarDoc: Boolean(cleanText(row['user.adhar']))
    });
  }

  items.sort((a, b) => (
    a.location_name.localeCompare(b.location_name) ||
    a.sctor_name.localeCompare(b.sctor_name) ||
    a.qrtr_type.localeCompare(b.qrtr_type) ||
    a.qrtr_no.localeCompare(b.qrtr_no, undefined, { numeric: true }) ||
    (Number(a.id) - Number(b.id))
  ));

  return {
    totalCount: items.length,
    quarterMasterCount,
    quarterRenewalCount,
    freshApplicationCount,
    items
  };
}

/**
 * Normalize the four quarter identity fields (location, sector, type, quarter no).
 */
function normalizeQuarterIdentity(input = {}) {
  const locId = cleanText(input.loc_id !== undefined ? input.loc_id : input.locId);
  const secId = cleanText(input.sec_id !== undefined ? input.sec_id : input.secId);
  const qrtrType = cleanText(input.qrtr_type !== undefined ? input.qrtr_type : input.qrtrType);
  const qrtrNo = cleanText(input.qrtr_no !== undefined ? input.qrtr_no : input.qrtrNo);

  return {
    locId,
    secId,
    qrtrType,
    qrtrNo,
    normalizedType: qrtrType.toUpperCase(),
    normalizedQrtrNo: qrtrNo.toUpperCase()
  };
}

/**
 * Check whether an active quarter with the same normalized Location, Sector, Quarter Type,
 * and Quarter No already exists across `quarters` (data1), `quarterAllotments` (data2),
 * or `applications` (data3), optionally excluding the record currently being updated.
 */
async function findQuarterDuplicate(models, query = {}) {
  const { excludeTable = null, excludeId = null } = query || {};
  const { locId, secId, normalizedType, normalizedQrtrNo } = normalizeQuarterIdentity(query);

  if (!locId || !secId || !normalizedType || !normalizedQrtrNo) {
    return { exists: false, duplicateIn: null, sourceLabel: null, record: null };
  }

  const normalizedMatchClauses = [
    Sequelize.where(Sequelize.fn('UPPER', Sequelize.fn('TRIM', Sequelize.col('qrtr_no'))), normalizedQrtrNo),
    Sequelize.where(Sequelize.fn('UPPER', Sequelize.fn('TRIM', Sequelize.col('qrtr_type'))), normalizedType)
  ];

  const baseWhere = {
    locationId: locId,
    sectorId: secId
  };

  let inactiveByType = { data1: [], data2: [], data3: [] };
  if (models.quarterHistory && typeof models.quarterHistory.findAll === 'function') {
    const inactiveRows = await models.quarterHistory.findAll({
      where: { [Op.or]: [{ is_current: false }, { status: { [Op.ne]: '1' } }] },
      attributes: ['source_type', 'source_record_id'],
      raw: true
    });
    for (const row of inactiveRows) {
      if (inactiveByType[row.source_type] && row.source_record_id) {
        inactiveByType[row.source_type].push(row.source_record_id);
      }
    }
  }

  const quarterWhere = {
    ...baseWhere,
    status: 1,
    [Op.and]: normalizedMatchClauses
  };
  const excludedData1 = [...inactiveByType.data1];
  if (excludeTable === 'data1' && excludeId !== null && excludeId !== undefined && excludeId !== '') {
    excludedData1.push(excludeId);
  }
  if (excludedData1.length > 0) {
    quarterWhere.id = { [Op.notIn]: excludedData1 };
  }

  const allotmentWhere = {
    ...baseWhere,
    status: 'Approved',
    [Op.and]: normalizedMatchClauses
  };
  const excludedData2 = [...inactiveByType.data2];
  if (excludeTable === 'data2' && excludeId !== null && excludeId !== undefined && excludeId !== '') {
    excludedData2.push(excludeId);
  }
  if (excludedData2.length > 0) {
    allotmentWhere.id = { [Op.notIn]: excludedData2 };
  }

  const applicationWhere = {
    ...baseWhere,
    status: 'Allotted',
    [Op.and]: [
      { [Op.or]: [{ is_deleted: 'No' }, { is_deleted: null }] },
      ...normalizedMatchClauses
    ]
  };
  const excludedData3 = [...inactiveByType.data3];
  if (excludeTable === 'data3' && excludeId !== null && excludeId !== undefined && excludeId !== '') {
    excludedData3.push(excludeId);
  }
  if (excludedData3.length > 0) {
    applicationWhere.id = { [Op.notIn]: excludedData3 };
  }

  const [existingQuarter, existingAllotment, existingApplication] = await Promise.all([
    models.quarter.findOne({ where: quarterWhere, attributes: ['id', 'qrtr_no', 'qrtr_type'], raw: true }),
    models.quarterAllotment.findOne({ where: allotmentWhere, attributes: ['id', 'qrtr_no', 'qrtr_type'], raw: true }),
    models.application.findOne({ where: applicationWhere, attributes: ['id', 'qrtr_no', 'qrtr_type'], raw: true })
  ]);

  if (existingQuarter) {
    return {
      exists: true,
      duplicateIn: 'data1',
      sourceLabel: SOURCE_LABELS.data1,
      record: existingQuarter
    };
  }
  if (existingAllotment) {
    return {
      exists: true,
      duplicateIn: 'data2',
      sourceLabel: SOURCE_LABELS.data2,
      record: existingAllotment
    };
  }
  if (existingApplication) {
    return {
      exists: true,
      duplicateIn: 'data3',
      sourceLabel: SOURCE_LABELS.data3,
      record: existingApplication
    };
  }

  return { exists: false, duplicateIn: null, sourceLabel: null, record: null };
}

/**
 * Validate, deduplicate across `users` and active `quarters`, and persist an Aadhaar number
 * for an active Quarter Master (data1), Quarter Renewal (data2), or Fresh Application (data3) row.
 */
async function saveQuarterAadhaar(
  models,
  findAadhaarDuplicateFn,
  { table_from, id, aadhaar_number, aadhaarDocFilename = null, prepareUserAadhaarDoc = null } = {}
) {
  const aadhaar = normalizeAadhaar(aadhaar_number);
  if (!aadhaar) {
    return { httpStatus: 400, status: false, message: 'Aadhaar number is required.' };
  }
  if (!isValidAadhaar(aadhaar)) {
    return { httpStatus: 400, status: false, message: 'Aadhaar number must be exactly 12 digits.' };
  }

  let excludeQuarterId = null;
  let excludeUserId = null;
  let existingHasDoc = false;

  if (table_from === 'data1') {
    const existingRow = await models.quarter.findOne({
      where: { id, status: 1 },
      attributes: ['id', 'qrtr_no', 'aadhaar_doc'],
      raw: true
    });
    if (!existingRow) {
      return { httpStatus: 404, status: false, message: 'Active Quarter Master record not found.' };
    }
    excludeQuarterId = existingRow.id;
    existingHasDoc = Boolean(cleanText(existingRow.aadhaar_doc));
  } else if (table_from === 'data2' || table_from === 'data3') {
    const sourceModel = table_from === 'data2' ? models.quarterAllotment : models.application;
    const existingRow = await sourceModel.findOne({
      where: { id },
      attributes: ['id', 'userId'],
      raw: true
    });
    if (!existingRow || !existingRow.userId) {
      return { httpStatus: 400, status: false, message: 'No linked user account found for this record.' };
    }
    excludeUserId = existingRow.userId;
    if (models.users && typeof models.users.findOne === 'function') {
      const userRow = await models.users.findOne({
        where: { id: excludeUserId },
        attributes: ['id', 'adhar'],
        raw: true
      });
      existingHasDoc = Boolean(userRow && cleanText(userRow.adhar));
    }
  } else {
    return { httpStatus: 400, status: false, message: 'Invalid record source.' };
  }

  const dup = await findAadhaarDuplicateFn(aadhaar, { excludeQuarterId, excludeUserId });
  if (dup.exists) {
    if (dup.existingUser) {
      return {
        httpStatus: 400,
        status: false,
        message: `This Aadhaar number is already registered in ${SOURCE_LABELS.users} (ID ${dup.existingUser.id}).`
      };
    }
    if (dup.existingQuarter) {
      return {
        httpStatus: 400,
        status: false,
        message: `This Aadhaar number is already registered in ${SOURCE_LABELS.data1} (ID ${dup.existingQuarter.id}, Qtr ${dup.existingQuarter.qrtr_no || '-'}).`
      };
    }
    return {
      httpStatus: 400,
      status: false,
      message: 'This Aadhaar number is already registered.'
    };
  }

  if (!aadhaarDocFilename && !existingHasDoc) {
    return { httpStatus: 400, status: false, message: 'Aadhaar Card document is required.' };
  }

  let savedQuarterDoc = null;
  let savedUserDoc = null;

  try {
    if (table_from === 'data1') {
      const updateFields = { aadhaar_number: aadhaar };
      if (aadhaarDocFilename) {
        updateFields.aadhaar_doc = aadhaarDocFilename;
        savedQuarterDoc = aadhaarDocFilename;
      }
      await models.quarter.update(updateFields, { where: { id: excludeQuarterId, status: 1 } });
      if (models.quarterHistory && typeof models.quarterHistory.update === 'function') {
        const histUpdate = { aadhaar_number: aadhaar };
        if (savedQuarterDoc) histUpdate.aadhaar_doc = `quarter_user/${savedQuarterDoc}`;
        await models.quarterHistory.update(histUpdate, {
          where: { source_type: 'data1', source_record_id: excludeQuarterId }
        });
      }
    } else {
      const updateFields = { aadhaar_number: aadhaar };
      if (aadhaarDocFilename) {
        const finalFilename = prepareUserAadhaarDoc
          ? await prepareUserAadhaarDoc(excludeUserId, aadhaarDocFilename)
          : aadhaarDocFilename;
        if (finalFilename) {
          updateFields.adhar = finalFilename;
          savedUserDoc = finalFilename;
        }
      }
      await models.users.update(updateFields, { where: { id: excludeUserId } });
      if (models.quarterHistory && typeof models.quarterHistory.update === 'function') {
        const histUpdate = { aadhaar_number: aadhaar };
        if (savedUserDoc) histUpdate.aadhaar_doc = `user/${excludeUserId}_/${savedUserDoc}`;
        await models.quarterHistory.update(histUpdate, {
          where: { source_type: table_from, source_record_id: id }
        });
      }
    }
  } catch (err) {
    if (err && (err.name === 'SequelizeUniqueConstraintError' || err.code === 'ER_DUP_ENTRY')) {
      return {
        httpStatus: 400,
        status: false,
        message: 'This Aadhaar number is already registered.'
      };
    }
    throw err;
  }

  return {
    httpStatus: 200,
    status: true,
    message: 'Aadhaar number saved successfully.',
    aadhaar_number: aadhaar,
    ...(savedQuarterDoc ? { aadhaar_doc: savedQuarterDoc } : {}),
    ...(savedUserDoc ? { adhar: savedUserDoc } : {})
  };
}

module.exports = {
  buildAadhaarDuplicateReport,
  buildQuarterDuplicateReport,
  fetchQuarterDuplicateReport,
  normalizeQuarterIdentity,
  findQuarterDuplicate,
  buildMissingAadhaarReport,
  saveQuarterAadhaar
};
