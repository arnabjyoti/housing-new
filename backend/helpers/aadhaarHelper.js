'use strict';

const { Op } = require('sequelize');
const usersModel = require('../models').users;
const quarterModel = require('../models').quarter;

function normalizeAadhaar(rawValue) {
  return rawValue !== undefined && rawValue !== null ? String(rawValue).trim() : '';
}

function isValidAadhaar(aadhaar) {
  return /^\d{12}$/.test(aadhaar);
}

/**
 * Check whether an Aadhaar number already exists in either `users`
 * or an active `quarters` row (status = 1), excluding optional IDs.
 */
async function findAadhaarDuplicate(aadhaar, { excludeUserId = null, excludeQuarterId = null } = {}) {
  const userWhere = { aadhaar_number: aadhaar };
  if (excludeUserId) {
    userWhere.id = { [Op.ne]: excludeUserId };
  }

  const quarterWhere = { aadhaar_number: aadhaar, status: 1 };
  if (excludeQuarterId) {
    quarterWhere.id = { [Op.ne]: excludeQuarterId };
  }

  const [existingUser, existingQuarter] = await Promise.all([
    usersModel.findOne({
      where: userWhere,
      attributes: ['id', 'email', 'phone_no', 'aadhaar_number'],
      raw: true
    }),
    quarterModel.findOne({
      where: quarterWhere,
      attributes: ['id', 'allottee_name', 'qrtr_no', 'aadhaar_number'],
      raw: true
    })
  ]);

  return {
    exists: Boolean(existingUser || existingQuarter),
    existingUser,
    existingQuarter
  };
}

module.exports = {
  normalizeAadhaar,
  isValidAadhaar,
  findAadhaarDuplicate
};
