'use strict';

const { Op } = require('sequelize');
const { normalizeQuarterIdentity } = require('./quarterDuplicatesHelper');
const { parseDob } = require('./dateHelper');

const SOURCE_LABELS = {
  data1: 'Quarter Master',
  data2: 'Quarter Renewal',
  data3: 'Fresh Application',
};

function cleanText(value) {
  return value === null || value === undefined ? '' : String(value).trim();
}

/**
 * Resolve stored filename or relative path to a `/docs/...` relative path
 * without moving any legacy files on disk.
 */
function resolveDocPath(rawValue, sourceType, userId) {
  const val = cleanText(rawValue);
  if (!val) return '';
  if (val.startsWith('quarter_user/') || val.startsWith('user/')) {
    return val;
  }
  if (sourceType === 'data1') {
    return `quarter_user/${val}`;
  }
  if ((sourceType === 'data2' || sourceType === 'data3') && userId) {
    return `user/${userId}_/${val}`;
  }
  return val;
}

/**
 * Pick the first non-empty string field value.
 */
function pickFirstText(...values) {
  for (const val of values) {
    const cleaned = cleanText(val);
    if (cleaned) return cleaned;
  }
  return null;
}

/**
 * Find an existing `quarter_units` row matching normalized identity, or create one.
 * Blocks if already `Occupied` by a different occupant unless `forceAllowDuplicate`
 * or `allowSameAadhaarTransition` applies.
 */
async function findOrRegisterQuarterUnit(
  models,
  identityInput,
  unitMeta = {},
  {
    excludeSourceType = null,
    excludeSourceId = null,
    allowBlankIdentity = false,
    allowSameAadhaarTransition = false,
    aadhaarNumber = null,
    forceAllowDuplicate = false,
  } = {}
) {
  const identity = normalizeQuarterIdentity(identityInput);
  if (!identity.locId || !identity.secId || !identity.normalizedType || !identity.normalizedQrtrNo) {
    if (allowBlankIdentity) {
      return { conflict: false, blank: true, unit: null, identity };
    }
    return {
      conflict: true,
      invalid: true,
      message: 'Location, sector, quarter type, and quarter number are required.',
      identity,
    };
  }

  let unit = await models.quarterUnit.findOne({
    where: {
      locationId: identity.locId,
      sectorId: identity.secId,
      normalized_type: identity.normalizedType,
      normalized_qrtr_no: identity.normalizedQrtrNo,
    },
    raw: true,
  });

  if (!unit) {
    const created = await models.quarterUnit.create({
      locationId: Number(identity.locId),
      sectorId: Number(identity.secId),
      qrtr_type: identity.qrtrType,
      qrtr_no: identity.qrtrNo,
      normalized_type: identity.normalizedType,
      normalized_qrtr_no: identity.normalizedQrtrNo,
      qrtr_longitude: pickFirstText(unitMeta.qrtr_longitude),
      qrtr_letitude: pickFirstText(unitMeta.qrtr_letitude),
      gMapLink: pickFirstText(unitMeta.gMapLink),
      photo_1: pickFirstText(unitMeta.photo_1),
      photo_2: pickFirstText(unitMeta.photo_2),
      photo_3: pickFirstText(unitMeta.photo_3),
      photo_4: pickFirstText(unitMeta.photo_4),
      photo_5: pickFirstText(unitMeta.photo_5),
      photo_6: pickFirstText(unitMeta.photo_6),
      photo_7: pickFirstText(unitMeta.photo_7),
      photo_8: pickFirstText(unitMeta.photo_8),
      occupancy_status: 'Occupied',
      status: '1',
    });
    return { conflict: false, blank: false, created: true, unit: created.get({ plain: true }), identity };
  }

  const activeHistories = await models.quarterHistory.findAll({
    where: {
      quarterUnitId: unit.id,
      is_current: true,
      status: '1',
    },
    raw: true,
  });

  const competing = activeHistories.filter(
    (h) => !(excludeSourceType && String(h.source_type) === String(excludeSourceType) && String(h.source_record_id) === String(excludeSourceId))
  );

  if (!forceAllowDuplicate && unit.status === '1' && competing.length > 0) {
    const cleanAadhaar = cleanText(aadhaarNumber);
    const sameAadhaarMatch =
      allowSameAadhaarTransition &&
      cleanAadhaar &&
      competing.every((h) => cleanText(h.aadhaar_number) === cleanAadhaar);

    if (sameAadhaarMatch) {
      const today = new Date().toISOString().slice(0, 10);
      await models.quarterHistory.update(
        {
          is_current: false,
          vacated_date: today,
          vacant_remark: 'Transitioned to Renewal',
        },
        {
          where: {
            id: { [Op.in]: competing.map((h) => h.id) },
          },
        }
      );
    } else {
      const first = competing[0];
      const sourceLabel = SOURCE_LABELS[first.source_type] || first.source_type;
      return {
        conflict: true,
        unit,
        identity,
        existingHistory: first,
        message: `Duplicate quarter: currently occupied in ${sourceLabel} (#${first.source_record_id}${first.allottee_name ? `, ${first.allottee_name}` : ''}). Mark it Vacant first before re-allotting.`,
      };
    }
  }

  const updateFields = {
    status: '1',
    occupancy_status: 'Occupied',
    qrtr_type: identity.qrtrType,
    qrtr_no: identity.qrtrNo,
  };
  for (const field of ['qrtr_longitude', 'qrtr_letitude', 'gMapLink', 'photo_1', 'photo_2', 'photo_3', 'photo_4', 'photo_5', 'photo_6', 'photo_7', 'photo_8']) {
    if (cleanText(unitMeta[field])) {
      updateFields[field] = cleanText(unitMeta[field]);
    }
  }

  await models.quarterUnit.update(updateFields, { where: { id: unit.id } });
  const refreshed = await models.quarterUnit.findByPk(unit.id, { raw: true });
  return { conflict: false, blank: false, created: false, unit: refreshed, identity };
}

/**
 * Recompute and persist `occupancy_status` and `current_history_id` on a quarterUnit
 * based on active `is_current = true` history records.
 */
async function syncUnitOccupancyState(models, quarterUnitId) {
  if (!quarterUnitId) return null;
  const currentRows = await models.quarterHistory.findAll({
    where: {
      quarterUnitId,
      is_current: true,
      status: '1',
    },
    order: [['id', 'DESC']],
    raw: true,
  });

  if (currentRows.length > 0) {
    await models.quarterUnit.update(
      {
        occupancy_status: 'Occupied',
        current_history_id: currentRows[0].id,
      },
      { where: { id: quarterUnitId } }
    );
    return { occupancy_status: 'Occupied', current_history_id: currentRows[0].id };
  }

  await models.quarterUnit.update(
    {
      occupancy_status: 'Vacant',
      current_history_id: null,
    },
    { where: { id: quarterUnitId } }
  );
  return { occupancy_status: 'Vacant', current_history_id: null };
}

/**
 * Insert or update a `quarter_histories` record keyed by `(source_type, source_record_id)`.
 */
async function upsertHistoryForSource(models, data) {
  const existing = await models.quarterHistory.findOne({
    where: {
      source_type: data.source_type,
      source_record_id: data.source_record_id,
    },
    raw: true,
  });

  const previousUnitId = existing ? existing.quarterUnitId : null;
  const nextUnitId = data.quarterUnitId !== undefined ? data.quarterUnitId : previousUnitId;

  const fields = {
    quarterUnitId: nextUnitId,
    source_type: data.source_type,
    source_record_id: data.source_record_id,
    userId: data.userId !== undefined ? data.userId : (existing ? existing.userId : null),
    allottee_name: data.allottee_name !== undefined ? data.allottee_name : (existing ? existing.allottee_name : null),
    aadhaar_number: data.aadhaar_number !== undefined ? data.aadhaar_number : (existing ? existing.aadhaar_number : null),
    aadhaar_doc: data.aadhaar_doc !== undefined ? data.aadhaar_doc : (existing ? existing.aadhaar_doc : null),
    dob: data.dob !== undefined ? data.dob : (existing ? existing.dob : null),
    designation: data.designation !== undefined ? data.designation : (existing ? existing.designation : null),
    departmentId: data.departmentId !== undefined ? data.departmentId : (existing ? existing.departmentId : null),
    allotment_order: data.allotment_order !== undefined ? data.allotment_order : (existing ? existing.allotment_order : null),
    allotted_date: data.allotted_date !== undefined ? data.allotted_date : (existing ? existing.allotted_date : null),
    is_current: data.is_current !== undefined ? data.is_current : (existing ? existing.is_current : true),
    status: data.status !== undefined ? data.status : (existing ? existing.status : '1'),
  };

  let saved;
  if (existing) {
    await models.quarterHistory.update(fields, { where: { id: existing.id } });
    saved = await models.quarterHistory.findByPk(existing.id, { raw: true });
  } else {
    const created = await models.quarterHistory.create(fields);
    saved = created.get({ plain: true });
  }

  if (previousUnitId && String(previousUnitId) !== String(nextUnitId)) {
    await syncUnitOccupancyState(models, previousUnitId);
  }
  if (nextUnitId) {
    await syncUnitOccupancyState(models, nextUnitId);
  }

  return saved;
}

/**
 * Mark an active occupancy (`quarter_histories` row) as Vacant, keeping full history intact.
 */
async function vacateOccupancy(models, { historyId = null, source_type = null, source_record_id = null, vacated_at, vacant_remark = '' } = {}) {
  const dateCheck = parseDob(vacated_at, { required: true });
  if (!dateCheck.valid) {
    return { httpStatus: 400, status: false, message: dateCheck.message || 'Valid vacated date is required.' };
  }

  let historyRow = null;
  if (historyId) {
    historyRow = await models.quarterHistory.findByPk(historyId, { raw: true });
  } else if (source_type && source_record_id) {
    historyRow = await models.quarterHistory.findOne({
      where: { source_type, source_record_id },
      raw: true,
    });
  }

  if (!historyRow || historyRow.status !== '1') {
    return { httpStatus: 404, status: false, message: 'Active quarter occupancy record not found.' };
  }

  if (!historyRow.is_current) {
    return { httpStatus: 400, status: false, message: 'This quarter occupancy is already marked as Vacant.' };
  }

  if (!historyRow.quarterUnitId) {
    return { httpStatus: 400, status: false, message: 'Cannot mark Vacant until Location, Sector, Type, and Quarter Number are assigned.' };
  }

  await models.quarterHistory.update(
    {
      is_current: false,
      vacated_date: dateCheck.value,
      vacant_remark: cleanText(vacant_remark) || null,
    },
    { where: { id: historyRow.id } }
  );

  const unitState = await syncUnitOccupancyState(models, historyRow.quarterUnitId);

  return {
    httpStatus: 200,
    status: true,
    message: 'Quarter marked as Vacant and moved to occupancy history.',
    historyId: historyRow.id,
    quarterUnitId: historyRow.quarterUnitId,
    vacated_date: dateCheck.value,
    occupancy_status: unitState ? unitState.occupancy_status : 'Vacant',
  };
}

function formatUnifiedRow({ history, unit, user, location, sector, department }) {
  const sourceType = history ? history.source_type : 'data1';
  const userId = history ? history.userId : null;

  const userFullName = user
    ? `${cleanText(user.f_name)} ${cleanText(user.l_name)}`.trim()
    : '';

  const allotteeName = pickFirstText(history && history.allottee_name, userFullName) || '';
  const aadhaarNumber = pickFirstText(history && history.aadhaar_number, user && user.aadhaar_number) || '';
  const aadhaarDoc = resolveDocPath(
    pickFirstText(history && history.aadhaar_doc, user && user.adhar),
    sourceType,
    userId
  );
  const dob = pickFirstText(history && history.dob, user && user.dob) || '';
  const designation = pickFirstText(history && history.designation, user && user.designation) || '';
  const deptName = (department && department.dept_name) || (user && user['department.dept_name']) || '';
  const deptId = (history && history.departmentId) || (user && user.departmentId) || '';

  const allotmentOrder = resolveDocPath(history && history.allotment_order, sourceType, userId);

  return {
    history_id: history ? history.id : null,
    quarter_unit_id: unit ? unit.id : (history ? history.quarterUnitId : null),
    id: history ? history.source_record_id : (unit ? unit.id : null),
    table_from: sourceType,
    source_label: SOURCE_LABELS[sourceType] || sourceType,
    status_type: sourceType === 'data3' ? 'Fresh' : null,
    occupancy_status: unit ? unit.occupancy_status : 'Occupied',
    is_vacant: unit ? unit.occupancy_status === 'Vacant' : false,
    is_current: history ? Boolean(history.is_current) : false,
    allotted_date: history ? history.allotted_date : null,
    vacated_date: history ? history.vacated_date : null,
    vacant_remark: history ? history.vacant_remark : null,
    loc_id: unit ? unit.locationId : '',
    sec_id: unit ? unit.sectorId : '',
    location_name: (location && location.loc_name) || '',
    sctor_name: (sector && sector.sctr_name) || '',
    qrtr_no: unit ? unit.qrtr_no : '',
    qrtr_type: unit ? unit.qrtr_type : '',
    qrtr_longitude: unit ? (unit.qrtr_longitude || '') : '',
    qrtr_letitude: unit ? (unit.qrtr_letitude || '') : '',
    gMapLink: unit ? (unit.gMapLink || '') : '',
    photo_1: unit ? cleanText(unit.photo_1) : '',
    photo_2: unit ? cleanText(unit.photo_2) : '',
    photo_3: unit ? cleanText(unit.photo_3) : '',
    photo_4: unit ? cleanText(unit.photo_4) : '',
    allottee_name: allotteeName,
    aadhaar_number: aadhaarNumber,
    aadhaar_doc: aadhaarDoc,
    adhar: aadhaarDoc,
    dob,
    designation,
    dept_name: deptName,
    department_id: deptId,
    allotment_order: allotmentOrder,
    userId,
  };
}

/**
 * Fetch unified active Occupied + Vacant quarter rows for the Quarter Details page.
 */
async function fetchUnifiedQuarterList(models) {
  const [units, histories, locations, sectors, departments] = await Promise.all([
    models.quarterUnit.findAll({ where: { status: '1' }, raw: true }),
    models.quarterHistory.findAll({
      where: { status: '1' },
      include: [
        {
          model: models.users,
          required: false,
          attributes: ['id', 'f_name', 'l_name', 'dob', 'aadhaar_number', 'adhar', 'designation', 'departmentId'],
          include: [{ model: models.department, required: false, attributes: ['id', 'dept_name'] }],
        },
        { model: models.department, required: false, attributes: ['id', 'dept_name'] },
      ],
      order: [['id', 'DESC']],
      raw: true,
    }),
    models.location.findAll({ attributes: ['id', 'loc_name'], raw: true }),
    models.sector.findAll({ attributes: ['id', 'sctr_name'], raw: true }),
    models.department.findAll({ attributes: ['id', 'dept_name'], raw: true }),
  ]);

  const locMap = new Map(locations.map((l) => [String(l.id), l]));
  const secMap = new Map(sectors.map((s) => [String(s.id), s]));
  const deptMap = new Map(departments.map((d) => [String(d.id), d]));
  const unitMap = new Map(units.map((u) => [String(u.id), u]));

  const historyCountByUnit = new Map();
  const latestHistoryByUnit = new Map();

  for (const h of histories) {
    if (!h.quarterUnitId) continue;
    const key = String(h.quarterUnitId);
    historyCountByUnit.set(key, (historyCountByUnit.get(key) || 0) + 1);
    if (!latestHistoryByUnit.has(key)) {
      latestHistoryByUnit.set(key, h);
    }
  }

  const extractJoined = (h) => {
    const user = h['user.id']
      ? {
          id: h['user.id'],
          f_name: h['user.f_name'],
          l_name: h['user.l_name'],
          dob: h['user.dob'],
          aadhaar_number: h['user.aadhaar_number'],
          adhar: h['user.adhar'],
          designation: h['user.designation'],
          departmentId: h['user.departmentId'],
          'department.dept_name': h['user.department.dept_name'],
        }
      : null;

    const deptId = h.departmentId || (user && user.departmentId);
    const department = h['department.dept_name']
      ? { id: deptId, dept_name: h['department.dept_name'] }
      : (deptId ? deptMap.get(String(deptId)) : null);

    return { user, department };
  };

  const rows = [];

  // 1. All current occupancies (including unassigned Allotted applications where quarterUnitId is null)
  for (const h of histories) {
    if (!h.is_current) continue;
    const unit = h.quarterUnitId ? unitMap.get(String(h.quarterUnitId)) : null;
    if (h.quarterUnitId && !unit) continue;
    const { user, department } = extractJoined(h);
    const location = unit && unit.locationId ? locMap.get(String(unit.locationId)) : null;
    const sector = unit && unit.sectorId ? secMap.get(String(unit.sectorId)) : null;

    const formatted = formatUnifiedRow({ history: h, unit, user, location, sector, department });
    formatted.history_count = unit ? (historyCountByUnit.get(String(unit.id)) || 1) : 1;
    rows.push(formatted);
  }

  // 2. Vacant quarter units (with last occupant details for reference)
  for (const unit of units) {
    if (unit.occupancy_status !== 'Vacant') continue;
    const lastHist = latestHistoryByUnit.get(String(unit.id)) || null;
    const { user, department } = lastHist ? extractJoined(lastHist) : { user: null, department: null };
    const location = unit.locationId ? locMap.get(String(unit.locationId)) : null;
    const sector = unit.sectorId ? secMap.get(String(unit.sectorId)) : null;

    const formatted = formatUnifiedRow({ history: lastHist, unit, user, location, sector, department });
    formatted.occupancy_status = 'Vacant';
    formatted.is_vacant = true;
    formatted.is_current = false;
    formatted.history_count = historyCountByUnit.get(String(unit.id)) || 0;
    rows.push(formatted);
  }

  return rows;
}

/**
 * Fetch a physical quarter unit and its complete past-to-present occupant timeline.
 */
async function getQuarterUnitHistory(models, unitId) {
  const unit = await models.quarterUnit.findByPk(unitId, {
    include: [
      { model: models.location, required: false, attributes: ['id', 'loc_name'] },
      { model: models.sector, required: false, attributes: ['id', 'sctr_name'] },
    ],
    raw: true,
  });
  if (!unit) {
    return null;
  }

  const histories = await models.quarterHistory.findAll({
    where: { quarterUnitId: unitId, status: '1' },
    include: [
      {
        model: models.users,
        required: false,
        attributes: ['id', 'f_name', 'l_name', 'dob', 'aadhaar_number', 'adhar', 'designation', 'departmentId'],
        include: [{ model: models.department, required: false, attributes: ['id', 'dept_name'] }],
      },
      { model: models.department, required: false, attributes: ['id', 'dept_name'] },
    ],
    order: [
      ['is_current', 'DESC'],
      ['vacated_date', 'DESC'],
      ['id', 'DESC'],
    ],
    raw: true,
  });

  const timeline = histories.map((h) => {
    const user = h['user.id']
      ? {
          id: h['user.id'],
          f_name: h['user.f_name'],
          l_name: h['user.l_name'],
          dob: h['user.dob'],
          aadhaar_number: h['user.aadhaar_number'],
          adhar: h['user.adhar'],
          designation: h['user.designation'],
          departmentId: h['user.departmentId'],
          'department.dept_name': h['user.department.dept_name'],
        }
      : null;

    const allotteeName = pickFirstText(
      h.allottee_name,
      user ? `${cleanText(user.f_name)} ${cleanText(user.l_name)}`.trim() : ''
    ) || '-';

    return {
      history_id: h.id,
      source_type: h.source_type,
      source_label: SOURCE_LABELS[h.source_type] || h.source_type,
      source_record_id: h.source_record_id,
      userId: h.userId,
      allottee_name: allotteeName,
      aadhaar_number: pickFirstText(h.aadhaar_number, user && user.aadhaar_number) || '-',
      aadhaar_doc: resolveDocPath(pickFirstText(h.aadhaar_doc, user && user.adhar), h.source_type, h.userId),
      dob: pickFirstText(h.dob, user && user.dob) || null,
      designation: pickFirstText(h.designation, user && user.designation) || '-',
      dept_name: h['department.dept_name'] || (user && user['department.dept_name']) || '-',
      allotment_order: resolveDocPath(h.allotment_order, h.source_type, h.userId),
      allotted_date: h.allotted_date || null,
      vacated_date: h.vacated_date || null,
      vacant_remark: h.vacant_remark || '',
      is_current: Boolean(h.is_current),
    };
  });

  return {
    unit: {
      id: unit.id,
      locationId: unit.locationId,
      sectorId: unit.sectorId,
      location_name: unit['location.loc_name'] || '-',
      sctor_name: unit['sector.sctr_name'] || '-',
      qrtr_type: unit.qrtr_type,
      qrtr_no: unit.qrtr_no,
      qrtr_longitude: unit.qrtr_longitude || '',
      qrtr_letitude: unit.qrtr_letitude || '',
      gMapLink: unit.gMapLink || '',
      occupancy_status: unit.occupancy_status,
      photo_1: unit.photo_1 || '',
      photo_2: unit.photo_2 || '',
      photo_3: unit.photo_3 || '',
      photo_4: unit.photo_4 || '',
    },
    history: timeline,
  };
}

/**
 * Extract 1 clean overview row per physical `quarter_units` entry for the Quarter Inventory & History list.
 */
async function fetchQuarterUnitsOverview(models) {
  const [units, histories, locations, sectors, departments] = await Promise.all([
    models.quarterUnit.findAll({ where: { status: '1' }, raw: true }),
    models.quarterHistory.findAll({
      where: { status: '1', quarterUnitId: { [Op.ne]: null } },
      include: [
        {
          model: models.users,
          required: false,
          attributes: ['id', 'f_name', 'l_name', 'dob', 'aadhaar_number', 'adhar', 'designation', 'departmentId'],
          include: [{ model: models.department, required: false, attributes: ['id', 'dept_name'] }],
        },
        { model: models.department, required: false, attributes: ['id', 'dept_name'] },
      ],
      order: [
        ['is_current', 'DESC'],
        ['id', 'DESC'],
      ],
      raw: true,
    }),
    models.location.findAll({ attributes: ['id', 'loc_name'], raw: true }),
    models.sector.findAll({ attributes: ['id', 'sctr_name'], raw: true }),
    models.department.findAll({ attributes: ['id', 'dept_name'], raw: true }),
  ]);

  const locMap = new Map(locations.map((l) => [String(l.id), l]));
  const secMap = new Map(sectors.map((s) => [String(s.id), s]));
  const deptMap = new Map(departments.map((d) => [String(d.id), d]));

  const byUnit = new Map();
  for (const h of histories) {
    const key = String(h.quarterUnitId);
    const list = byUnit.get(key) || [];
    list.push(h);
    byUnit.set(key, list);
  }

  const rows = units.map((unit) => {
    const unitHistories = byUnit.get(String(unit.id)) || [];
    const primaryHist = unitHistories.find((h) => h.is_current) || unitHistories[0] || null;
    const pastCount = unitHistories.filter((h) => !h.is_current).length;

    const userFullName = primaryHist && primaryHist['user.id']
      ? `${cleanText(primaryHist['user.f_name'])} ${cleanText(primaryHist['user.l_name'])}`.trim()
      : '';
    const allotteeName = primaryHist
      ? (pickFirstText(primaryHist.allottee_name, userFullName) || '-')
      : '-';
    const aadhaarNumber = primaryHist
      ? (pickFirstText(primaryHist.aadhaar_number, primaryHist['user.aadhaar_number']) || '-')
      : '-';
    const deptId = primaryHist ? (primaryHist.departmentId || primaryHist['user.departmentId'] || '') : '';
    const deptName = primaryHist
      ? ((primaryHist['department.dept_name'] || primaryHist['user.department.dept_name']) ||
        (deptId && deptMap.get(String(deptId)) ? deptMap.get(String(deptId)).dept_name : '') ||
        '-')
      : '-';
    const designation = primaryHist
      ? (pickFirstText(primaryHist.designation, primaryHist['user.designation']) || '-')
      : '-';

    const location = unit.locationId ? locMap.get(String(unit.locationId)) : null;
    const sector = unit.sectorId ? secMap.get(String(unit.sectorId)) : null;

    return {
      quarter_unit_id: unit.id,
      loc_id: unit.locationId,
      sec_id: unit.sectorId,
      location_name: (location && location.loc_name) || '-',
      sctor_name: (sector && sector.sctr_name) || '-',
      qrtr_type: unit.qrtr_type,
      qrtr_no: unit.qrtr_no,
      qrtr_longitude: unit.qrtr_longitude || '',
      qrtr_letitude: unit.qrtr_letitude || '',
      gMapLink: unit.gMapLink || '',
      occupancy_status: unit.occupancy_status,
      is_vacant: unit.occupancy_status === 'Vacant',
      current_allottee: allotteeName,
      current_aadhaar: aadhaarNumber,
      dept_name: deptName,
      department_id: deptId,
      designation,
      source_type: primaryHist ? primaryHist.source_type : '',
      source_label: primaryHist ? (SOURCE_LABELS[primaryHist.source_type] || primaryHist.source_type) : '-',
      allotted_date: primaryHist ? (primaryHist.allotted_date || null) : null,
      vacated_date: primaryHist ? (primaryHist.vacated_date || null) : null,
      vacant_remark: primaryHist ? (primaryHist.vacant_remark || '') : '',
      history_count: unitHistories.length,
      past_count: pastCount,
      photo_1: unit.photo_1 || '',
      photo_2: unit.photo_2 || '',
      photo_3: unit.photo_3 || '',
      photo_4: unit.photo_4 || '',
    };
  });

  rows.sort((a, b) => (
    a.location_name.localeCompare(b.location_name) ||
    a.sctor_name.localeCompare(b.sctor_name) ||
    a.qrtr_type.localeCompare(b.qrtr_type) ||
    a.qrtr_no.localeCompare(b.qrtr_no, undefined, { numeric: true })
  ));

  return rows;
}

module.exports = {
  SOURCE_LABELS,
  resolveDocPath,
  findOrRegisterQuarterUnit,
  syncUnitOccupancyState,
  upsertHistoryForSource,
  vacateOccupancy,
  fetchUnifiedQuarterList,
  fetchQuarterUnitsOverview,
  getQuarterUnitHistory,
};
