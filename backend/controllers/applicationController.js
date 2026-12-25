'use strict';

const db = require('../models');
const applicationModel = db.application;
const usersModel = db.users;
const departmentModel = db.department;
const sectorModel = db.sector;
const locationModel = db.location;
const quarterAllotmentModel = db.quarterAllotment;
const quarterModel = db.quarter;
const quarterUnitModel = db.quarterUnit;
const quarterHistoryModel = db.quarterHistory;
const path = require('path');
const { Op } = require('sequelize');
const Sequelize = require('sequelize');

const env = process.env.NODE_ENV || 'production';
const config = require(path.join(__dirname, '/../config/config.json'))[env];

const { createUploadConfig, createEntityDirectory } = require('../helpers/fileUploadHelper');
const { normalizeQuarterIdentity, findQuarterDuplicate } = require('../helpers/quarterDuplicatesHelper');
const {
  resolveDocPath,
  findOrRegisterQuarterUnit,
  upsertHistoryForSource
} = require('../helpers/quarterRegistryHelper');

// ─── Multer config ────────────────────────────────────────────────────────────
const upload_config = createUploadConfig({
  basePath: config.FILE_UPLOAD_PATH,
  subFolder: 'user',
  useIdSubfolder: true,
  getIdFromReq: (req) => (req.body && (req.body.userId || req.body.dbid)) || 'default'
});

// ─── Shared error handler ─────────────────────────────────────────────────────
function dbError(res, err) {
  console.error('[applicationController] DB error:', err.message || err);
  return res.status(500).send({ status: false, message: 'An internal server error occurred.' });
}

module.exports = {
  upload_config,

  checkDirectory(directory, callback) {
    try {
      const { ensureDirectory } = require('../helpers/fileUploadHelper');
      ensureDirectory(directory);
      if (typeof callback === 'function') callback();
    } catch (err) {
      console.error('[applicationController] checkDirectory error:', err.message);
      if (typeof callback === 'function') callback(err);
    }
  },

  createDirectory(project, callback) {
    const projectId = project && (project.id || project);
    if (!projectId) {
      if (typeof callback === 'function') callback({ status: false, message: 'Invalid ID' });
      return;
    }
    try {
      const dest = createEntityDirectory(projectId, 'user', config.FILE_UPLOAD_PATH);
      if (typeof callback === 'function') callback({ status: true, path: dest });
    } catch (err) {
      console.error('[applicationController] createDirectory error:', err.message);
      if (typeof callback === 'function') callback({ status: false, error: err.message });
    }
  },

  // ── Counts (properly wrapped async) ──────────────────────────────────────
  async quarterAllocationCount(req, res) {
    try {
      const activeApplicationWhere = { [Op.or]: [{ is_deleted: 'No' }, { is_deleted: null }] };
      const [allocationTotal, allocationPending, allocationRejected, allocationApproved] = await Promise.all([
        applicationModel.count({
          where: {
            ...activeApplicationWhere,
            status: { [Op.in]: ['Apply', 'Approved', 'Verified', 'Rejected'] }
          }
        }),
        applicationModel.count({
          where: {
            ...activeApplicationWhere,
            status: { [Op.in]: ['Apply', 'Verified'] }
          }
        }),
        applicationModel.count({ where: { ...activeApplicationWhere, status: 'Rejected' } }),
        applicationModel.count({ where: { ...activeApplicationWhere, status: 'Approved' } })
      ]);
      return res.status(200).send({ allocationTotal, allocationPending, allocationRejected, allocationApproved });
    } catch (err) {
      return dbError(res, err);
    }
  },

  // ── Apply for fresh quarter ────────────────────────────────────────────────
  applyQuarter(req, res) {
    return applicationModel
      .create({
        anx_a: req.file ? req.file.filename : null,
        userId: req.body.dbid,
        departmentId: req.body.departmentId,
        reference_no: req.body.reference_no,
        map_loc: req.body.map_loc,
        apply_place: req.body.apply_place,
        apply_date: req.body.apply_date,
        status: 'Apply',
        status_type: 'Fresh',
        is_deleted: 'No'
      })
      .then(project => res.status(200).send({ message: project.reference_no, status: true }))
      .catch(err => dbError(res, err));
  },

  checkUser(req, res) {
    return applicationModel
      .findOne({ where: { userId: req.body.requestObject }, order: [['id', 'DESC']], raw: true })
      .then(data => res.status(200).send(data))
      .catch(err => dbError(res, err));
  },

  applyData(req, res) {
    return applicationModel
      .findAll({
        raw: true,
        where: {
          [Op.or]: [{ is_deleted: 'No' }, { is_deleted: null }]
        },
        include: [
          { model: usersModel, required: false },
          { model: departmentModel, required: false }
        ],
        order: [[usersModel, 'dojs', 'ASC']]
      })
      .then(data => res.status(200).send(data))
      .catch(err => dbError(res, err));
  },

  freshApplyData(req, res) {
    return applicationModel
      .findOne({
        where: { id: req.params.rqstId },
        order: [['id', 'DESC']],
        raw: true,
        include: [
          {
            model: usersModel,
            required: false,
            include: [{ model: departmentModel, required: false }]
          },
          { model: sectorModel, required: false },
          { model: locationModel, required: false }
        ]
      })
      .then(data => res.status(200).send(data))
      .catch(err => dbError(res, err));
  },

  // ── Admin decision actions ─────────────────────────────────────────────────
  acceptFreshQuarter(req, res) {
    const r = req.body.requestObject;
    applicationModel
      .update(
        { status: r.status, remark: r.remark, start_date: r.startDate, renewal_date: r.renewalDate },
        { where: { id: r.rqstId } }
      )
      .then(() => res.status(200).send({ message: r.rqstId, status: true }))
      .catch(err => dbError(res, err));
  },

  rejectFreshQuarter(req, res) {
    const r = req.body.requestObject;
    applicationModel
      .update({ status: r.status, remark: r.remark }, { where: { id: r.rqstId } })
      .then(() => res.status(200).send({ message: r.rqstId, status: true }))
      .catch(err => dbError(res, err));
  },

  verifiedFreshQuarter(req, res) {
    const r = req.body.requestObject;
    applicationModel
      .update({ status: r.status, remark: 'Application is verified', verify_date: r.startDate }, { where: { id: r.rqstId } })
      .then(() => res.status(200).send({ message: r.rqstId, status: true }))
      .catch(err => dbError(res, err));
  },

  async allotedFreshQuarter(req, res) {
    try {
      const r = req.body.requestObject || {};
      const existing = await applicationModel.findByPk(r.rqstId, {
        include: [{ model: usersModel, required: false }],
        raw: true
      });
      if (!existing) {
        return res.status(404).send({ status: false, message: 'Application not found.' });
      }

      const locId = r.loc_id !== undefined ? r.loc_id : existing.locationId;
      const secId = r.sec_id !== undefined ? r.sec_id : existing.sectorId;
      const qrtrType = r.qrtr_type !== undefined ? r.qrtr_type : existing.qrtr_type;
      const qrtrNo = r.qrtr_no !== undefined ? r.qrtr_no : existing.qrtr_no;

      const reg = await findOrRegisterQuarterUnit(
        db,
        { loc_id: locId, sec_id: secId, qrtr_type: qrtrType, qrtr_no: qrtrNo },
        {
          qrtr_longitude: existing.qrtr_longitude,
          qrtr_letitude: existing.qrtr_letitude,
          gMapLink: existing.map_loc
        },
        {
          excludeSourceType: 'data3',
          excludeSourceId: existing.id,
          allowBlankIdentity: true
        }
      );

      if (reg.conflict) {
        return res.status(400).send({ status: false, message: reg.message });
      }

      const quarterUnitId = reg.unit ? reg.unit.id : (existing.quarterUnitId || null);
      const updateFields = { status: 'Allotted', allottedDate: r.allottedDate };
      if (reg.unit) {
        updateFields.locationId = reg.unit.locationId;
        updateFields.sectorId = reg.unit.sectorId;
        updateFields.qrtr_type = reg.unit.qrtr_type;
        updateFields.qrtr_no = reg.unit.qrtr_no;
        updateFields.quarterUnitId = reg.unit.id;
      }

      await applicationModel.update(updateFields, { where: { id: r.rqstId } });

      const userId = existing.userId || existing['user.id'] || null;
      const allotteeName = existing['user.id']
        ? `${existing['user.f_name'] || ''} ${existing['user.l_name'] || ''}`.trim()
        : '';

      await upsertHistoryForSource(db, {
        quarterUnitId,
        source_type: 'data3',
        source_record_id: Number(r.rqstId),
        userId,
        allottee_name: allotteeName || null,
        aadhaar_number: existing['user.aadhaar_number'] || null,
        aadhaar_doc: resolveDocPath(existing['user.adhar'], 'data3', userId) || null,
        dob: existing['user.dob'] || null,
        designation: existing['user.designation'] || null,
        departmentId: existing['user.departmentId'] || existing.departmentId || null,
        allotment_order: resolveDocPath(existing.allot_order, 'data3', userId) || null,
        allotted_date: r.allottedDate || existing.start_date || existing.apply_date || null,
        is_current: true,
        status: '1'
      });

      return res.status(200).send({ message: r.rqstId, status: true });
    } catch (err) {
      return dbError(res, err);
    }
  },

  getApproveFreshData(req, res) {
    return applicationModel
      .findAll({
        where: { status: 'Allotted', is_deleted: 'No' },
        order: [['id', 'DESC']],
        raw: true,
        include: [
          {
            model: usersModel,
            required: false,
            attributes: ['id', 'f_name', 'l_name', 'designation', 'civic_charge', 'dob', 'aadhaar_number', 'adhar'],
            include: [{ model: departmentModel, required: false, attributes: ['dept_name'] }]
          },
          { model: sectorModel, required: false, attributes: ['sctr_name', 'id'] },
          { model: locationModel, required: false, attributes: ['loc_name', 'id'] }
        ],
        attributes: [
          'id', 'status_type', 'qrtr_no', 'qrtr_type', 'map_loc', 'allot_order',
          'userId', 'photo_1', 'photo_2', 'photo_3', 'photo_4',
          [Sequelize.col('sector.sctr_name'), 'sctr_name'],
          [Sequelize.col('location.loc_name'), 'loc_name']
        ]
      })
      .then(data => res.status(200).send(data))
      .catch(err => dbError(res, err));
  },

  // ── Update fresh quarter (duplicate check) ────────────────────────────────
  async updateFreshQuarter(req, res) {
    try {
      const requestData = req.body;
      const quarterIdentity = normalizeQuarterIdentity({
        loc_id: requestData.loc_id,
        sec_id: requestData.sec_id,
        qrtr_type: requestData.qrtr_type,
        qrtr_no: requestData.qrtr_no
      });

      if (!quarterIdentity.locId || !quarterIdentity.secId || !quarterIdentity.qrtrType || !quarterIdentity.qrtrNo) {
        return res.status(400).send({
          status: false,
          message: 'Location, sector, quarter type, and quarter number are required.'
        });
      }

      const existing = await applicationModel.findByPk(requestData.id, {
        include: [{ model: usersModel, required: false }],
        raw: true
      });
      if (!existing) {
        return res.status(404).send({ status: false, message: 'Quarter not found.' });
      }

      const quarterDup = await findQuarterDuplicate(
        {
          quarter: quarterModel,
          quarterAllotment: quarterAllotmentModel,
          application: applicationModel,
          quarterHistory: quarterHistoryModel
        },
        {
          ...quarterIdentity,
          excludeTable: 'data3',
          excludeId: requestData.id
        }
      );

      if (quarterDup.exists) {
        return res.status(400).send({
          status: false,
          message: `Duplicate quarter: same Location, Sector, Quarter Type, and Quarter No already exists in ${quarterDup.sourceLabel} (#${quarterDup.record.id}).`
        });
      }

      const userId = existing.userId || existing['user.id'] || null;
      const reg = await findOrRegisterQuarterUnit(
        db,
        quarterIdentity,
        {
          qrtr_longitude: requestData.qrtr_longitude !== undefined ? requestData.qrtr_longitude : existing.qrtr_longitude,
          qrtr_letitude: requestData.qrtr_letitude !== undefined ? requestData.qrtr_letitude : existing.qrtr_letitude,
          gMapLink: requestData.gMapLink !== undefined ? requestData.gMapLink : existing.map_loc,
          photo_1: resolveDocPath(existing.photo_1, 'data3', userId),
          photo_2: resolveDocPath(existing.photo_2, 'data3', userId),
          photo_3: resolveDocPath(existing.photo_3, 'data3', userId),
          photo_4: resolveDocPath(existing.photo_4, 'data3', userId)
        },
        {
          excludeSourceType: 'data3',
          excludeSourceId: requestData.id
        }
      );

      if (reg.conflict) {
        return res.status(400).send({ status: false, message: reg.message });
      }

      const appUpdateFields = {
        qrtr_no: quarterIdentity.qrtrNo,
        qrtr_type: quarterIdentity.qrtrType,
        sectorId: quarterIdentity.secId,
        locationId: quarterIdentity.locId,
        quarterUnitId: reg.unit ? reg.unit.id : null
      };
      if (requestData.gMapLink !== undefined) appUpdateFields.map_loc = requestData.gMapLink;
      if (requestData.qrtr_longitude !== undefined) appUpdateFields.qrtr_longitude = requestData.qrtr_longitude;
      if (requestData.qrtr_letitude !== undefined) appUpdateFields.qrtr_letitude = requestData.qrtr_letitude;

      await applicationModel.update(appUpdateFields, { where: { id: requestData.id } });

      const allotteeName = existing['user.id']
        ? `${existing['user.f_name'] || ''} ${existing['user.l_name'] || ''}`.trim()
        : '';

      await upsertHistoryForSource(db, {
        quarterUnitId: reg.unit ? reg.unit.id : null,
        source_type: 'data3',
        source_record_id: Number(requestData.id),
        userId,
        allottee_name: allotteeName || null,
        aadhaar_number: existing['user.aadhaar_number'] || null,
        aadhaar_doc: resolveDocPath(existing['user.adhar'], 'data3', userId) || null,
        dob: existing['user.dob'] || null,
        designation: existing['user.designation'] || null,
        departmentId: existing['user.departmentId'] || existing.departmentId || null,
        allotment_order: resolveDocPath(existing.allot_order, 'data3', userId) || null,
        allotted_date: existing.allottedDate || existing.start_date || existing.apply_date || null
      });

      return res.status(200).send({ status: true, message: 'Quarter updated successfully.' });
    } catch (err) {
      if (!res.headersSent) return dbError(res, err);
    }
  },

  // ── Update allotted photo ─────────────────────────────────────────────────
  async updateQuarterAllotedPhoto(req, res) {
    try {
      const photoMap = {
        Allot: 'allot_order',
        photo1: 'photo_1',
        photo2: 'photo_2',
        photo3: 'photo_3',
        photo4: 'photo_4'
      };
      const fieldKey = photoMap[req.body.photo_number];
      if (!fieldKey) {
        return res.status(400).send({ status: false, message: 'Invalid photo number' });
      }
      const filename = req.file ? req.file.filename : null;
      await applicationModel.update({ [fieldKey]: filename }, { where: { id: req.body.dbid } });

      const histRow = await quarterHistoryModel.findOne({
        where: { source_type: 'data3', source_record_id: req.body.dbid },
        raw: true
      });
      if (histRow) {
        const effectiveUserId = histRow.userId || req.body.userId;
        const docPath = resolveDocPath(filename, 'data3', effectiveUserId);
        if (req.body.photo_number === 'Allot') {
          await quarterHistoryModel.update({ allotment_order: docPath }, { where: { id: histRow.id } });
        } else if (histRow.quarterUnitId) {
          await quarterUnitModel.update({ [fieldKey]: docPath }, { where: { id: histRow.quarterUnitId } });
        }
      }

      return res.status(200).send({ message: req.body.dbid, status: true, filename });
    } catch (err) {
      return dbError(res, err);
    }
  }
};