'use strict';

const { Op } = require('sequelize');
const activityLogModel = require('../models').activityLog;
const usersModel = require('../models').users;

const ALLOWED_OUTCOMES = ['Success', 'Failed'];

function trimText(value) {
  return value === null || value === undefined ? '' : String(value).trim();
}

async function requireSuperAdmin(req, res) {
  const userId = req.user && req.user.id;
  if (!userId) {
    res.status(401).send({ status: false, message: 'Authentication is required.' });
    return null;
  }
  const user = await usersModel.findByPk(userId, { raw: true });
  if (!user || !user.active || user.role !== 'admin' || user.accessKeyword !== 'SuperAdmin') {
    res.status(403).send({ status: false, message: 'Only SuperAdmin can access activity logs.' });
    return null;
  }
  return user;
}

function buildFilterWhere(query) {
  const conditions = [];

  const outcomeFilter = trimText(query.outcome);
  if (outcomeFilter && ALLOWED_OUTCOMES.includes(outcomeFilter)) {
    conditions.push({ outcome: outcomeFilter });
  }

  const searchFilter = trimText(query.search);
  if (searchFilter) {
    const pattern = `%${searchFilter}%`;
    conditions.push({
      [Op.or]: [
        { description: { [Op.like]: pattern } },
        { action: { [Op.like]: pattern } },
        { actorName: { [Op.like]: pattern } },
        { actorEmail: { [Op.like]: pattern } },
        { endpoint: { [Op.like]: pattern } },
        { targetId: { [Op.like]: pattern } }
      ]
    });
  }

  const dateFrom = trimText(query.dateFrom);
  const dateTo = trimText(query.dateTo);
  if (dateFrom || dateTo) {
    const range = {};
    if (dateFrom) {
      const start = new Date(`${dateFrom}T00:00:00.000`);
      if (!Number.isNaN(start.getTime())) {
        range[Op.gte] = start;
      }
    }
    if (dateTo) {
      const end = new Date(`${dateTo}T23:59:59.999`);
      if (!Number.isNaN(end.getTime())) {
        range[Op.lte] = end;
      }
    }
    if (Object.keys(range).length > 0 || Object.getOwnPropertySymbols(range).length > 0) {
      conditions.push({ createdAt: range });
    }
  }

  if (conditions.length === 0) {
    return {};
  }
  return conditions.length === 1 ? conditions[0] : { [Op.and]: conditions };
}

module.exports = {
  async list(req, res) {
    try {
      const superAdmin = await requireSuperAdmin(req, res);
      if (!superAdmin) return;

      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || 20));
      const offset = (page - 1) * pageSize;
      const where = buildFilterWhere(req.query || {});

      const [listResult, totalAll, successCount, failedCount] = await Promise.all([
        activityLogModel.findAndCountAll({
          where,
          order: [['createdAt', 'DESC'], ['id', 'DESC']],
          limit: pageSize,
          offset,
          raw: true
        }),
        activityLogModel.count(),
        activityLogModel.count({ where: { outcome: 'Success' } }),
        activityLogModel.count({ where: { outcome: 'Failed' } })
      ]);

      return res.status(200).send({
        status: true,
        items: listResult.rows,
        total: listResult.count,
        page,
        pageSize,
        summary: {
          totalAll,
          successCount,
          failedCount
        }
      });
    } catch (err) {
      console.error('[activityLogController] list error:', err.message || err);
      return res.status(500).send({ status: false, message: 'Failed to load activity logs.' });
    }
  }
};
