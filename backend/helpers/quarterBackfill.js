'use strict';

const { Op } = require('sequelize');
const { normalizeQuarterIdentity } = require('./quarterDuplicatesHelper');
const {
  resolveDocPath,
  findOrRegisterQuarterUnit,
  upsertHistoryForSource,
} = require('./quarterRegistryHelper');

function cleanText(value) {
  return value === null || value === undefined ? '' : String(value).trim();
}

function formatUserFullName(user) {
  if (!user) return null;
  const full = `${cleanText(user.f_name)} ${cleanText(user.l_name)}`.trim();
  return full || null;
}

/**
 * Idempotently backfill `quarter_units` and `quarter_histories` from active
 * `quarters` (data1), `quarterAllotments` (data2), and `applications` (data3).
 *
 * Existing rows and files on disk are preserved; duplicate records are kept visible
 * in `quarter_histories` without deleting or overwriting any occupant.
 */
async function backfillQuarterRegistry(models) {
  const [quarterRows, allotmentRows, applicationRows] = await Promise.all([
    models.quarter.findAll({
      where: { status: 1 },
      order: [['id', 'ASC']],
      raw: true,
    }),
    models.quarterAllotment.findAll({
      where: { status: 'Approved' },
      include: [{ model: models.users, required: false }],
      order: [['id', 'ASC']],
      raw: true,
    }),
    models.application.findAll({
      where: {
        status: 'Allotted',
        [Op.or]: [{ is_deleted: 'No' }, { is_deleted: null }],
      },
      include: [{ model: models.users, required: false }],
      order: [['id', 'ASC']],
      raw: true,
    }),
  ]);

  const stats = {
    unitsCreated: 0,
    unitsReused: 0,
    historiesSynced: 0,
    blankKeyHistories: 0,
  };

  const syncRow = async ({ source_type, source_record_id, identityInput, unitMeta, historyPayload, onLinked }) => {
    const existingHistory = await models.quarterHistory.findOne({
      where: { source_type, source_record_id },
      raw: true,
    });
    if (existingHistory) {
      stats.historiesSynced += 1;
      if (onLinked && existingHistory.quarterUnitId) {
        await onLinked(existingHistory.quarterUnitId);
      }
      return;
    }

    const identity = normalizeQuarterIdentity(identityInput);
    let unitId = null;

    if (identity.locId && identity.secId && identity.normalizedType && identity.normalizedQrtrNo) {
      const reg = await findOrRegisterQuarterUnit(models, identityInput, unitMeta, {
        forceAllowDuplicate: true,
        allowBlankIdentity: true,
      });
      if (reg && reg.unit) {
        unitId = reg.unit.id;
        if (reg.created) stats.unitsCreated += 1;
        else stats.unitsReused += 1;
      }
    } else {
      stats.blankKeyHistories += 1;
    }

    await upsertHistoryForSource(models, {
      ...historyPayload,
      quarterUnitId: unitId,
      source_type,
      source_record_id,
      is_current: true,
      status: '1',
    });

    if (onLinked && unitId) {
      await onLinked(unitId);
    }

    stats.historiesSynced += 1;
  };

  for (const row of quarterRows) {
    await syncRow({
      source_type: 'data1',
      source_record_id: row.id,
      identityInput: {
        loc_id: row.locationId,
        sec_id: row.sectorId,
        qrtr_type: row.qrtr_type,
        qrtr_no: row.qrtr_no,
      },
      unitMeta: {
        qrtr_longitude: row.qrtr_longitude,
        qrtr_letitude: row.qrtr_letitude,
        gMapLink: row.gMapLink,
        photo_1: resolveDocPath(row.photo_1, 'data1', null),
        photo_2: resolveDocPath(row.photo_2, 'data1', null),
        photo_3: resolveDocPath(row.photo_3, 'data1', null),
        photo_4: resolveDocPath(row.photo_4, 'data1', null),
        photo_5: resolveDocPath(row.photo_5, 'data1', null),
        photo_6: resolveDocPath(row.photo_6, 'data1', null),
        photo_7: resolveDocPath(row.photo_7, 'data1', null),
        photo_8: resolveDocPath(row.photo_8, 'data1', null),
      },
      historyPayload: {
        userId: null,
        allottee_name: row.allottee_name,
        aadhaar_number: row.aadhaar_number || null,
        aadhaar_doc: resolveDocPath(row.aadhaar_doc, 'data1', null) || null,
        dob: row.dob || null,
        designation: row.designation,
        departmentId: row.departmentId || null,
        allotment_order: resolveDocPath(row.allotment_order, 'data1', null) || null,
        allotted_date: row.createdAt ? new Date(row.createdAt).toISOString().slice(0, 10) : null,
      },
    });
  }

  for (const row of allotmentRows) {
    const userId = row.userId || row['user.id'] || null;
    const userObj = row['user.id']
      ? { f_name: row['user.f_name'], l_name: row['user.l_name'] }
      : null;

    await syncRow({
      source_type: 'data2',
      source_record_id: row.id,
      identityInput: {
        loc_id: row.locationId,
        sec_id: row.sectorId,
        qrtr_type: row.qrtr_type,
        qrtr_no: row.qrtr_no,
      },
      unitMeta: {
        qrtr_longitude: row.qrtr_longitude,
        qrtr_letitude: row.qrtr_letitude,
        gMapLink: row.map_loc,
        photo_1: resolveDocPath(row.photo_1, 'data2', userId),
        photo_2: resolveDocPath(row.photo_2, 'data2', userId),
        photo_3: resolveDocPath(row.photo_3, 'data2', userId),
        photo_4: resolveDocPath(row.photo_4, 'data2', userId),
      },
      historyPayload: {
        userId,
        allottee_name: formatUserFullName(userObj),
        aadhaar_number: row['user.aadhaar_number'] || null,
        aadhaar_doc: resolveDocPath(row['user.adhar'], 'data2', userId) || null,
        dob: row['user.dob'] || null,
        designation: row['user.designation'] || null,
        departmentId: row['user.departmentId'] || null,
        allotment_order: resolveDocPath(row.allot_order || row.photo_1, 'data2', userId) || null,
        allotted_date: row.startDate || row.applyDate || null,
      },
      onLinked: async (unitId) => {
        if (!row.quarterUnitId) {
          await models.quarterAllotment.update({ quarterUnitId: unitId }, { where: { id: row.id } });
        }
      },
    });
  }

  for (const row of applicationRows) {
    const userId = row.userId || row['user.id'] || null;
    const userObj = row['user.id']
      ? { f_name: row['user.f_name'], l_name: row['user.l_name'] }
      : null;

    await syncRow({
      source_type: 'data3',
      source_record_id: row.id,
      identityInput: {
        loc_id: row.locationId,
        sec_id: row.sectorId,
        qrtr_type: row.qrtr_type,
        qrtr_no: row.qrtr_no,
      },
      unitMeta: {
        qrtr_longitude: row.qrtr_longitude,
        qrtr_letitude: row.qrtr_letitude,
        gMapLink: row.map_loc,
        photo_1: resolveDocPath(row.photo_1, 'data3', userId),
        photo_2: resolveDocPath(row.photo_2, 'data3', userId),
        photo_3: resolveDocPath(row.photo_3, 'data3', userId),
        photo_4: resolveDocPath(row.photo_4, 'data3', userId),
      },
      historyPayload: {
        userId,
        allottee_name: formatUserFullName(userObj),
        aadhaar_number: row['user.aadhaar_number'] || null,
        aadhaar_doc: resolveDocPath(row['user.adhar'], 'data3', userId) || null,
        dob: row['user.dob'] || null,
        designation: row['user.designation'] || null,
        departmentId: row['user.departmentId'] || null,
        allotment_order: resolveDocPath(row.allot_order, 'data3', userId) || null,
        allotted_date: row.allottedDate || row.start_date || row.apply_date || null,
      },
      onLinked: async (unitId) => {
        if (!row.quarterUnitId) {
          await models.application.update({ quarterUnitId: unitId }, { where: { id: row.id } });
        }
      },
    });
  }

  return stats;
}

if (require.main === module) {
  const db = require('../models');
  backfillQuarterRegistry(db)
    .then((stats) => {
      console.log('BACKFILL_COMPLETE:', JSON.stringify(stats));
      process.exit(0);
    })
    .catch((err) => {
      console.error('BACKFILL_FAILED:', err);
      process.exit(1);
    });
}

module.exports = {
  backfillQuarterRegistry,
};
