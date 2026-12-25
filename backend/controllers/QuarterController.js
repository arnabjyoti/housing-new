'use strict';

const db = require('../models');
const quarterModel = db.quarter;
const sectorModel = db.sector;
const locationModel = db.location;
const courtCaseModel = db.courtCase;
const courtCaseImageModel = db.courtCaseImage;
const departmentModel = db.department;
const applicationModel = db.application;
const quarterAllotmentModel = db.quarterAllotment;
const quarterDeleteRequestModel = db.quarterDeleteRequest;
const usersModel = db.users;
const quarterUnitModel = db.quarterUnit;
const quarterHistoryModel = db.quarterHistory;
const path = require('path');
const fs = require('fs');
const { Op } = require('sequelize');

const env = process.env.NODE_ENV || 'production';
const config = require(path.join(__dirname, '/../config/config.json'))[env];

const { createUploadConfig, createEntityDirectory } = require('../helpers/fileUploadHelper');
const { normalizeAadhaar, isValidAadhaar, findAadhaarDuplicate } = require('../helpers/aadhaarHelper');
const { parseDob } = require('../helpers/dateHelper');
const {
  fetchQuarterDuplicateReport,
  normalizeQuarterIdentity,
  findQuarterDuplicate,
  saveQuarterAadhaar
} = require('../helpers/quarterDuplicatesHelper');
const {
  resolveDocPath,
  findOrRegisterQuarterUnit,
  syncUnitOccupancyState,
  upsertHistoryForSource,
  vacateOccupancy,
  fetchUnifiedQuarterList,
  fetchQuarterUnitsOverview,
  getQuarterUnitHistory
} = require('../helpers/quarterRegistryHelper');

// ─── Shared error handler ─────────────────────────────────────────────────────
function dbError(res, err) {
  console.error('[QuarterController] DB error:', err.message || err);
  return res.status(500).send({ status: false, message: 'An internal server error occurred.' });
}

function removeUploadedFile(file) {
  if (!file || !file.path) return;
  try {
    if (fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
  } catch (err) {
    console.warn('[QuarterController] Cleanup warning:', err.message);
  }
}

function cleanupUploadedFiles(files) {
  files.filter(Boolean).forEach(removeUploadedFile);
}

function moveUploadedFileToUserDir(file, userId) {
  if (!file || !file.path || !userId) return null;
  const userDir = createEntityDirectory(userId, 'user', config.FILE_UPLOAD_PATH);
  const filename = file.filename || path.basename(file.path);
  const targetPath = path.join(userDir, filename);
  try {
    fs.renameSync(file.path, targetPath);
  } catch (err) {
    if (err && err.code === 'EXDEV') {
      fs.copyFileSync(file.path, targetPath);
      fs.unlinkSync(file.path);
    } else {
      throw err;
    }
  }
  return filename;
}



module.exports = {



  upload_config: createUploadConfig({
    basePath: config.FILE_UPLOAD_PATH,
    subFolder: 'quarter_user',
    useIdSubfolder: false   // quarter files go flat into quarter_user/
  }),

  checkDirectory(directory, callback) {
    try {
      const { ensureDirectory } = require('../helpers/fileUploadHelper');
      ensureDirectory(directory);
      if (typeof callback === 'function') callback();
    } catch (err) {
      console.error('[QuarterController] checkDirectory error:', err.message);
      if (typeof callback === 'function') callback(err);
    }
  },




  getQuarter(req, res) {
    quarterModel
      .findAll({
        raw: true,
        where: {
          status: 1
        },
        include: [
          {
            model: sectorModel,
            required: false,
          },
          {
            model: locationModel,
            required: false,
          },
          {
            model: departmentModel,
            required: false,
          }
        ],
      })
      .then(quarter => res.status(200).send(quarter))
      .catch(err => dbError(res, err));
  },

  async getUnifiedQuarters(req, res) {
    try {
      const rows = await fetchUnifiedQuarterList(db);
      return res.status(200).send(rows);
    } catch (err) {
      return dbError(res, err);
    }
  },

  async getQuarterUnitsList(req, res) {
    try {
      const rows = await fetchQuarterUnitsOverview(db);
      return res.status(200).send(rows);
    } catch (err) {
      return dbError(res, err);
    }
  },

  async getQuarterHistory(req, res) {
    try {
      const unitId = Number(req.params.unitId);
      if (!unitId) {
        return res.status(400).send({ status: false, message: 'Quarter unit ID is required.' });
      }
      const data = await getQuarterUnitHistory(db, unitId);
      if (!data) {
        return res.status(404).send({ status: false, message: 'Quarter unit not found.' });
      }
      return res.status(200).send({ status: true, ...data });
    } catch (err) {
      return dbError(res, err);
    }
  },

  async vacateQuarter(req, res) {
    try {
      const payload = (req.body && req.body.requestObject) || req.body || {};
      const result = await vacateOccupancy(db, {
        historyId: payload.historyId || payload.history_id || null,
        source_type: payload.table_from || payload.source_type || null,
        source_record_id: payload.id || payload.source_record_id || null,
        vacated_at: payload.vacated_at || payload.vacated_date,
        vacant_remark: payload.vacant_remark || payload.remark || ''
      });
      return res.status(result.httpStatus).send(result);
    } catch (err) {
      return dbError(res, err);
    }
  },

  async getQuarterDuplicates(req, res) {
    try {
      const report = await fetchQuarterDuplicateReport({
        users: usersModel,
        quarter: quarterModel,
        quarterAllotment: quarterAllotmentModel,
        application: applicationModel,
        sector: sectorModel,
        location: locationModel,
        department: departmentModel,
        quarterHistory: quarterHistoryModel,
        quarterUnit: quarterUnitModel
      });
      return res.status(200).send({ status: true, ...report });
    } catch (err) {
      return dbError(res, err);
    }
  },

  async updateQuarterAadhaar(req, res) {
    const uploadedFile = req.file || null;
    try {
      const payload = (req.body && req.body.requestObject) || req.body || {};
      const aadhaarDocFilename = uploadedFile ? (uploadedFile.filename || uploadedFile.originalname) : null;
      const result = await saveQuarterAadhaar(
        {
          users: usersModel,
          quarter: quarterModel,
          quarterAllotment: quarterAllotmentModel,
          application: applicationModel,
          quarterHistory: quarterHistoryModel
        },
        findAadhaarDuplicate,
        {
          ...payload,
          aadhaarDocFilename,
          prepareUserAadhaarDoc: async (userId) => moveUploadedFileToUserDir(uploadedFile, userId)
        }
      );
      if (!result.status && uploadedFile) {
        removeUploadedFile(uploadedFile);
      }
      return res.status(result.httpStatus).send({
        status: result.status,
        message: result.message,
        ...(result.aadhaar_number ? { aadhaar_number: result.aadhaar_number } : {}),
        ...(result.aadhaar_doc ? { aadhaar_doc: result.aadhaar_doc } : {}),
        ...(result.adhar ? { adhar: result.adhar } : {})
      });
    } catch (err) {
      removeUploadedFile(uploadedFile);
      return dbError(res, err);
    }
  },

  async addQuarter(req, res) {
    const allotmentFile = (req.files && req.files.file && req.files.file[0]) || req.file || null;
    const aadhaarFile = (req.files && req.files.aadhaar_file && req.files.aadhaar_file[0]) || null;
    try {
      const aadhaar_number = normalizeAadhaar(req.body.aadhaar_number);
      if (!aadhaar_number) {
        cleanupUploadedFiles([allotmentFile, aadhaarFile]);
        return res.status(400).send({ status: false, message: 'Aadhaar number is required.' });
      }
      if (!isValidAadhaar(aadhaar_number)) {
        cleanupUploadedFiles([allotmentFile, aadhaarFile]);
        return res.status(400).send({ status: false, message: 'Aadhaar number must be exactly 12 digits.' });
      }
      if (!aadhaarFile) {
        cleanupUploadedFiles([allotmentFile, aadhaarFile]);
        return res.status(400).send({ status: false, message: 'Aadhaar Card document is required.' });
      }

      const quarterIdentity = normalizeQuarterIdentity({
        loc_id: req.body.loc_id,
        sec_id: req.body.sec_id,
        qrtr_type: req.body.type,
        qrtr_no: req.body.qrtr_no
      });

      if (!quarterIdentity.locId || !quarterIdentity.secId || !quarterIdentity.qrtrType || !quarterIdentity.qrtrNo) {
        cleanupUploadedFiles([allotmentFile, aadhaarFile]);
        return res.status(400).send({
          status: false,
          message: 'Location, sector, quarter type, and quarter number are required.'
        });
      }

      const [quarterDup, aadhaarCheck] = await Promise.all([
        findQuarterDuplicate(
          {
            quarter: quarterModel,
            quarterAllotment: quarterAllotmentModel,
            application: applicationModel,
            quarterHistory: quarterHistoryModel
          },
          quarterIdentity
        ),
        findAadhaarDuplicate(aadhaar_number)
      ]);

      if (quarterDup.exists) {
        cleanupUploadedFiles([allotmentFile, aadhaarFile]);
        return res.status(400).send({
          status: false,
          message: `Duplicate quarter: same Location, Sector, Quarter Type, and Quarter No already exists in ${quarterDup.sourceLabel} (#${quarterDup.record.id}).`
        });
      }

      if (aadhaarCheck.exists) {
        cleanupUploadedFiles([allotmentFile, aadhaarFile]);
        return res.status(400).send({
          status: false,
          message: 'Aadhaar number is already registered.'
        });
      }

      const dobResult = parseDob(req.body.dob, { required: true });
      if (!dobResult.valid) {
        cleanupUploadedFiles([allotmentFile, aadhaarFile]);
        return res.status(400).send({
          status: false,
          message: dobResult.message
        });
      }

      const reg = await findOrRegisterQuarterUnit(db, quarterIdentity, {
        qrtr_longitude: req.body.qrtr_longitude,
        qrtr_letitude: req.body.qrtr_letitude,
        gMapLink: req.body.gMapLink,
      });

      if (reg.conflict) {
        cleanupUploadedFiles([allotmentFile, aadhaarFile]);
        return res.status(400).send({
          status: false,
          message: reg.message
        });
      }

      const aadhaarFilename = aadhaarFile ? (aadhaarFile.filename || aadhaarFile.originalname) : null;
      const allotmentFilename = allotmentFile ? (allotmentFile.filename || allotmentFile.originalname) : null;

      const project = await quarterModel.create({
        allottee_name: req.body.allottee_name,
        aadhaar_number,
        aadhaar_doc: aadhaarFilename,
        dob: dobResult.value,
        designation: req.body.designation,
        gMapLink: req.body.gMapLink,
        qrtr_no: quarterIdentity.qrtrNo,
        qrtr_type: quarterIdentity.qrtrType,
        qrtr_longitude: req.body.qrtr_longitude,
        qrtr_letitude: req.body.qrtr_letitude,
        sectorId: quarterIdentity.secId,
        locationId: quarterIdentity.locId,
        departmentId: req.body.department_id,
        status: "1",
        allotment_order: allotmentFilename,
      });

      await upsertHistoryForSource(db, {
        quarterUnitId: reg.unit ? reg.unit.id : null,
        source_type: 'data1',
        source_record_id: project.id,
        allottee_name: req.body.allottee_name,
        aadhaar_number,
        aadhaar_doc: resolveDocPath(aadhaarFilename, 'data1', null) || null,
        dob: dobResult.value,
        designation: req.body.designation,
        departmentId: req.body.department_id || null,
        allotment_order: resolveDocPath(allotmentFilename, 'data1', null) || null,
        allotted_date: new Date().toISOString().slice(0, 10),
        is_current: true,
        status: '1',
      });

      return res.status(200).send({
        status: true,
        message: "Quarter added successfully",
        quarterId: project.id,
        quarterUnitId: reg.unit ? reg.unit.id : null,
        aadhaar_doc: project.aadhaar_doc
      });
    } catch (err) {
      cleanupUploadedFiles([allotmentFile, aadhaarFile]);
      return dbError(res, err);
    }
  },

  updateQuarter(req, res) {
    const reqObj = (req.body && req.body.requestObject) || {};
    const targetId = reqObj.ID || reqObj.id;
    if (!targetId) {
      return res.status(400).send({ status: false, message: 'Quarter ID is required' });
    }
    const newData = {};
    if (reqObj.allottee_name) newData.allottee_name = reqObj.allottee_name;
    if (reqObj.qrtr_no) newData.qrtr_no = reqObj.qrtr_no;
    if (reqObj.designation) newData.designation = reqObj.designation;
    if (reqObj.department_id) newData.departmentId = reqObj.department_id;
    if (reqObj.sec_id) newData.sectorId = reqObj.sec_id;
    if (reqObj.loc_id) newData.locationId = reqObj.loc_id;

    quarterModel
      .update(newData, {
        where: {
          id: targetId
        }
      })
      .then(p => res.status(200).send(p))
      .catch(err => dbError(res, err));
  },


  checkQuarter(req, res) {
    quarterModel
      .findAll({
        where: {
          sectorId: req.params.req,
          status: 1
        },
        raw: true
      })
      .then(data => res.status(200).send(data))
      .catch(err => dbError(res, err));
  },

  async deleteQuarter(req, res) {
    try {
      const requestObject = req.body.requestObject || {};
      const { table_from, status, qId, userId } = requestObject;

      if (!requestObject.approvedRequestId) {
        const requester = await usersModel.findOne({ where: { id: userId }, raw: true });
        if (!requester || requester.role !== 'admin') {
          return res.status(403).send({ status: false, message: 'Only admin users can request a quarter deletion.' });
        }
        const existing = await quarterDeleteRequestModel.findOne({
          where: { targetId: qId, tableFrom: table_from, status: 'Pending' }
        });
        if (existing) {
          return res.status(409).send({ status: false, message: 'A deletion request for this quarter is already pending.' });
        }
        await quarterDeleteRequestModel.create({
          targetId: qId, tableFrom: table_from, requestedById: requester.id,
          requestedByName: `${requester.f_name || ''} ${requester.l_name || ''}`.trim(),
          status: 'Pending'
        });
        return res.status(202).send({ status: true, message: 'Deletion request sent to SuperAdmin for approval.' });
      }

      const approvedRequest = await quarterDeleteRequestModel.findOne({
        where: { id: requestObject.approvedRequestId, targetId: qId, tableFrom: table_from, status: 'Approved' }
      });
      if (!approvedRequest) {
        return res.status(403).send({ status: false, message: 'An approved deletion request is required.' });
      }

      if (table_from === 'data3') {
        const result = await applicationModel.update({ is_deleted: 'Yes' }, { where: { id: qId } });
        const hist = await quarterHistoryModel.findOne({ where: { source_type: 'data3', source_record_id: qId }, raw: true });
        if (hist) {
          await quarterHistoryModel.update({ status: '0', is_current: false }, { where: { id: hist.id } });
          if (hist.quarterUnitId) await syncUnitOccupancyState(db, hist.quarterUnitId);
        }
        return res.status(200).send({ message: 'Updated in data3 table', data: result });
      }
      const targetType = table_from === 'data2' ? 'data2' : 'data1';
      const result = await (targetType === 'data2'
        ? quarterAllotmentModel.update({ status: 'Deleted' }, { where: { id: qId } })
        : quarterModel.update({ status }, { where: { id: qId } }));
      const hist = await quarterHistoryModel.findOne({ where: { source_type: targetType, source_record_id: qId }, raw: true });
      if (hist) {
        await quarterHistoryModel.update({ status: '0', is_current: false }, { where: { id: hist.id } });
        if (hist.quarterUnitId) await syncUnitOccupancyState(db, hist.quarterUnitId);
      }
      return res.status(200).send({ message: result });
    } catch (err) {
      return dbError(res, err);
    }
  },

  async getQuarterDeleteRequests(req, res) {
    try {
      const requestObject = req.body.requestObject || {};
      const reviewer = await usersModel.findOne({ where: { id: requestObject.userId }, raw: true });
      if (!reviewer || reviewer.role !== 'admin' || reviewer.accessKeyword !== 'SuperAdmin') {
        return res.status(403).send({ status: false, message: 'Only SuperAdmin can view deletion requests.' });
      }
      const requests = await quarterDeleteRequestModel.findAll({
        where: { status: 'Pending' }, order: [['createdAt', 'DESC']], raw: true
      });
      const requestsWithQuarterDetails = await Promise.all(requests.map(async (deleteRequest) => {
        const sourceModel = deleteRequest.tableFrom === 'data1' ? quarterModel
          : deleteRequest.tableFrom === 'data2' ? quarterAllotmentModel
            : applicationModel;
        const quarter = await sourceModel.findOne({
          where: { id: deleteRequest.targetId },
          include: [
            { model: sectorModel, required: false, attributes: ['sctr_name'] },
            { model: locationModel, required: false, attributes: ['loc_name'] },
            ...(deleteRequest.tableFrom === 'data1' ? [] : [{ model: usersModel, required: false, attributes: ['f_name', 'l_name'] }])
          ],
          raw: true
        });
        return {
          ...deleteRequest,
          allotteeName: quarter?.allottee_name || `${quarter?.['user.f_name'] || ''} ${quarter?.['user.l_name'] || ''}`.trim() || '-',
          locationName: quarter?.['location.loc_name'] || '-',
          sectorName: quarter?.['sector.sctr_name'] || '-',
          quarterNo: quarter?.qrtr_no || '-',
          quarterType: quarter?.qrtr_type || '-'
        };
      }));
      return res.status(200).send(requestsWithQuarterDetails);
    } catch (err) {
      return dbError(res, err);
    }
  },

  async reviewQuarterDeleteRequest(req, res) {
    try {
      const requestObject = req.body.requestObject || {};
      const reviewer = await usersModel.findOne({ where: { id: requestObject.userId }, raw: true });
      if (!reviewer || reviewer.role !== 'admin' || reviewer.accessKeyword !== 'SuperAdmin') {
        return res.status(403).send({ status: false, message: 'Only SuperAdmin can approve or reject deletion requests.' });
      }
      if (!['Approved', 'Rejected'].includes(requestObject.decision)) {
        return res.status(400).send({ status: false, message: 'Invalid review decision.' });
      }
      const [updated] = await quarterDeleteRequestModel.update(
        { status: requestObject.decision, reviewedById: reviewer.id, reviewedAt: new Date() },
        { where: { id: requestObject.requestId, status: 'Pending' } }
      );
      if (!updated) return res.status(404).send({ status: false, message: 'Pending deletion request not found.' });
      if (requestObject.decision === 'Rejected') {
        return res.status(200).send({ status: true, message: 'Deletion request rejected.' });
      }
      const pendingRequest = await quarterDeleteRequestModel.findByPk(requestObject.requestId, { raw: true });
      req.body.requestObject = { qId: pendingRequest.targetId, table_from: pendingRequest.tableFrom, status: 0, approvedRequestId: pendingRequest.id };
      return module.exports.deleteQuarter(req, res);
    } catch (err) {
      return dbError(res, err);
    }
  },

  async updateQuarterData(req, res) {
    try {
      const requestData = req.body;
      const aadhaar_number = normalizeAadhaar(requestData.aadhaar_number);

      if (!aadhaar_number) {
        return res.status(400).send({ status: false, message: 'Aadhaar number is required.' });
      }
      if (!isValidAadhaar(aadhaar_number)) {
        return res.status(400).send({ status: false, message: 'Aadhaar number must be exactly 12 digits.' });
      }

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

      const [quarterDup, aadhaarCheck, existingQuarter] = await Promise.all([
        findQuarterDuplicate(
          {
            quarter: quarterModel,
            quarterAllotment: quarterAllotmentModel,
            application: applicationModel,
            quarterHistory: quarterHistoryModel
          },
          {
            ...quarterIdentity,
            excludeTable: 'data1',
            excludeId: requestData.id
          }
        ),
        findAadhaarDuplicate(aadhaar_number, { excludeQuarterId: requestData.id }),
        quarterModel.findOne({
          where: { id: requestData.id },
          raw: true
        })
      ]);

      if (!existingQuarter) {
        return res.status(404).send({
          status: false,
          message: 'Quarter not found.'
        });
      }

      if (!existingQuarter.aadhaar_doc || !String(existingQuarter.aadhaar_doc).trim()) {
        return res.status(400).send({
          status: false,
          message: 'Aadhaar Card document is required. Please upload Aadhaar Card first.'
        });
      }

      if (quarterDup.exists) {
        return res.status(400).send({
          status: false,
          message: `Duplicate quarter: same Location, Sector, Quarter Type, and Quarter No already exists in ${quarterDup.sourceLabel} (#${quarterDup.record.id}).`
        });
      }

      if (aadhaarCheck.exists) {
        return res.status(400).send({
          status: false,
          message: "Aadhaar number is already registered."
        });
      }

      const reg = await findOrRegisterQuarterUnit(
        db,
        quarterIdentity,
        {
          qrtr_longitude: requestData.qrtr_longitude,
          qrtr_letitude: requestData.qrtr_letitude,
          gMapLink: requestData.gMapLink,
        },
        {
          excludeSourceType: 'data1',
          excludeSourceId: requestData.id
        }
      );

      if (reg.conflict) {
        return res.status(400).send({
          status: false,
          message: reg.message
        });
      }

      const newData = {
        allottee_name: requestData.allottee_name,
        aadhaar_number,
        departmentId: requestData.department_id,
        designation: requestData.designation,
        gMapLink: requestData.gMapLink,
        qrtr_no: quarterIdentity.qrtrNo,
        qrtr_type: quarterIdentity.qrtrType,
        sectorId: quarterIdentity.secId,
        locationId: quarterIdentity.locId,
        qrtr_longitude: requestData.qrtr_longitude,
        qrtr_letitude: requestData.qrtr_letitude,
      };

      if (requestData.dob !== undefined) {
        const dobResult = parseDob(requestData.dob);
        if (!dobResult.valid) {
          return res.status(400).send({ status: false, message: dobResult.message });
        }
        newData.dob = dobResult.value;
      }

      await quarterModel.update(newData, {
        where: { id: requestData.id }
      });

      await upsertHistoryForSource(db, {
        quarterUnitId: reg.unit ? reg.unit.id : null,
        source_type: 'data1',
        source_record_id: Number(requestData.id),
        allottee_name: newData.allottee_name,
        aadhaar_number,
        aadhaar_doc: resolveDocPath(existingQuarter.aadhaar_doc, 'data1', null) || null,
        dob: newData.dob !== undefined ? newData.dob : existingQuarter.dob,
        designation: newData.designation,
        departmentId: newData.departmentId || null,
        allotment_order: resolveDocPath(existingQuarter.allotment_order, 'data1', null) || null,
      });

      return res.status(200).send({ status: true, message: 'Quarter updated successfully.' });
    } catch (err) {
      if (!res.headersSent) return dbError(res, err);
    }
  },




  async updatePhoto2(req, res) {
    try {
      const savedFilename = req.file ? (req.file.filename || req.file.originalname) : null;
      if (!savedFilename) {
        return res.status(400).send({ status: false, message: 'File is required' });
      }
      let fieldObj = null;
      let unitFieldObj = null;
      let histFieldObj = null;
      const docPath = resolveDocPath(savedFilename, 'data1', null);

      if (req.body.photo_number == "Allot") {
        fieldObj = { allotment_order: savedFilename };
        histFieldObj = { allotment_order: docPath };
      } else if (req.body.photo_number == "aadhaar") {
        fieldObj = { aadhaar_doc: savedFilename };
        histFieldObj = { aadhaar_doc: docPath };
      } else if (req.body.photo_number == "photo1") {
        fieldObj = { photo_1: savedFilename };
        unitFieldObj = { photo_1: docPath };
      } else if (req.body.photo_number == "photo2") {
        fieldObj = { photo_2: savedFilename };
        unitFieldObj = { photo_2: docPath };
      } else if (req.body.photo_number == "photo3") {
        fieldObj = { photo_3: savedFilename };
        unitFieldObj = { photo_3: docPath };
      } else if (req.body.photo_number == "photo4") {
        fieldObj = { photo_4: savedFilename };
        unitFieldObj = { photo_4: docPath };
      }

      if (!fieldObj) {
        return res.status(400).send({ status: false, message: 'Invalid photo number' });
      }

      await quarterModel.update(fieldObj, { where: { id: req.body.dbid } });

      const histRow = await quarterHistoryModel.findOne({
        where: { source_type: 'data1', source_record_id: req.body.dbid },
        raw: true
      });
      if (histRow) {
        if (histFieldObj) {
          await quarterHistoryModel.update(histFieldObj, { where: { id: histRow.id } });
        }
        if (unitFieldObj && histRow.quarterUnitId) {
          await quarterUnitModel.update(unitFieldObj, { where: { id: histRow.quarterUnitId } });
        }
      }

      return res.status(200).send({ status: true, message: req.body.dbid, filename: docPath });
    } catch (err) {
      return dbError(res, err);
    }
  },
};
