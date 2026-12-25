'use strict';

const { Op } = require('sequelize');
const models = require('../models');
const usersModel = models.users;
const quarterModel = models.quarter;
const quarterHistoryModel = models.quarterHistory;

function normalizeAadhaar(rawValue) {
  return rawValue !== undefined && rawValue !== null ? String(rawValue).trim() : '';
}

function isValidAadhaar(aadhaar) {
  return /^\d{12}$/.test(aadhaar);
}

/**
 * Check whether an Aadhaar number already exists in either `users`
 * or an active occupied quarter record (ignoring vacated history rows),
 * excluding optional IDs.
 */
async function findAadhaarDuplicate(aadhaar, { excludeUserId = null, excludeQuarterId = null } = {}) {
  const userWhere = { aadhaar_number: aadhaar };
  if (excludeUserId) {
    userWhere.id = { [Op.ne]: excludeUserId };
  }

  let vacatedQuarterIds = [];
  if (quarterHistoryModel) {
    const vacatedData1 = await quarterHistoryModel.findAll({
      where: {
        source_type: 'data1',
        [Op.or]: [{ is_current: false }, { status: { [Op.ne]: '1' } }]
      },
      attributes: ['source_record_id'],
      raw: true
    });
    vacatedQuarterIds = vacatedData1.map((h) => h.source_record_id).filter(Boolean);
  }

  const quarterWhere = { aadhaar_number: aadhaar, status: 1 };
  const excludedQuarterIds = [...vacatedQuarterIds];
  if (excludeQuarterId) {
    excludedQuarterIds.push(excludeQuarterId);
  }
  if (excludedQuarterIds.length > 0) {
    quarterWhere.id = { [Op.notIn]: excludedQuarterIds };
  }

  const historyWhere = {
    aadhaar_number: aadhaar,
    is_current: true,
    status: '1'
  };
  if (excludeQuarterId) {
    historyWhere[Op.not] = {
      source_type: 'data1',
      source_record_id: excludeQuarterId
    };
  }
  if (excludeUserId) {
    historyWhere.userId = {
      [Op.or]: [{ [Op.ne]: excludeUserId }, { [Op.is]: null }]
    };
  }

  const [existingUser, existingQuarter, existingHistory] = await Promise.all([
    usersModel.findOne({
      where: userWhere,
      attributes: ['id', 'email', 'phone_no', 'aadhaar_number'],
      raw: true
    }),
    quarterModel.findOne({
      where: quarterWhere,
      attributes: ['id', 'allottee_name', 'qrtr_no', 'aadhaar_number'],
      raw: true
    }),
    quarterHistoryModel
      ? quarterHistoryModel.findOne({
          where: historyWhere,
          attributes: ['id', 'source_type', 'source_record_id', 'allottee_name', 'aadhaar_number'],
          raw: true
        })
      : Promise.resolve(null)
  ]);

  const resolvedQuarter = existingQuarter || (existingHistory && existingHistory.source_type === 'data1'
    ? { id: existingHistory.source_record_id, allottee_name: existingHistory.allottee_name, qrtr_no: '-', aadhaar_number: existingHistory.aadhaar_number }
    : null);

  return {
    exists: Boolean(existingUser || resolvedQuarter || existingHistory),
    existingUser,
    existingQuarter: resolvedQuarter
  };
}

module.exports = {
  normalizeAadhaar,
  isValidAadhaar,
  findAadhaarDuplicate
};
