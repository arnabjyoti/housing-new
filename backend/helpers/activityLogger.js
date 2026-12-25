'use strict';

const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/authMiddleware');

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Legacy read endpoints exposed over POST; do not record them as mutations.
const READ_ONLY_POST_PATHS = new Set([
  '/api/userDetails',
  '/api/checkUser',
  '/api/quarterApplyDetails',
  '/api/nocPromotionData',
  '/api/noAccomodationData',
  '/api/checkRepairData',
  '/api/userHomeCounter',
  '/api/quarterDeleteRequests',
  '/api/encroachmentDeleteRequests'
]);

const EXACT_ROUTE_MAP = new Map([
  ['/api/authenticate', { module: 'Auth', action: 'LOGIN', label: 'signed in' }],
  ['/api/sendOtp', { module: 'Auth', action: 'SEND_OTP', label: 'requested a login OTP' }],
  ['/api/sendEmailOtp', { module: 'Auth', action: 'SEND_EMAIL_OTP', label: 'requested an email verification OTP' }],
  ['/api/sendMobileOtp', { module: 'Auth', action: 'SEND_MOBILE_OTP', label: 'requested a mobile verification OTP' }],
  ['/api/verifyEmail', { module: 'Auth', action: 'VERIFY_EMAIL', label: 'verified email address' }],
  ['/api/verifyPhone', { module: 'Auth', action: 'VERIFY_PHONE', label: 'verified phone number' }],
  ['/api/verifyAadhaar', { module: 'Auth', action: 'VERIFY_AADHAAR', label: 'verified Aadhaar number' }],

  ['/api/createUser', { module: 'Users', action: 'CREATE_USER', label: 'created a user account' }],
  ['/api/updateUserData', { module: 'Users', action: 'UPDATE_PROFILE', label: 'updated user profile' }],
  ['/api/updateQuarterRequest', { module: 'Users', action: 'UPDATE_APPLICANT_PROFILE', label: 'updated applicant profile details' }],
  ['/api/uploadAnx', { module: 'Users', action: 'UPLOAD_ANNEXURE', label: 'uploaded Annexure A document' }],
  ['/api/uploadPan', { module: 'Users', action: 'UPLOAD_PAN', label: 'uploaded PAN document' }],
  ['/api/uploadAdhar', { module: 'Users', action: 'UPLOAD_AADHAAR', label: 'uploaded Aadhaar document' }],
  ['/api/uploadPhoto', { module: 'Users', action: 'UPLOAD_PHOTO', label: 'uploaded applicant photo' }],
  ['/api/uploadSign', { module: 'Users', action: 'UPLOAD_SIGN', label: 'uploaded applicant signature' }],
  ['/api/uploadIcard', { module: 'Users', action: 'UPLOAD_ICARD', label: 'uploaded employee ID card' }],
  ['/api/uploadAppointment', { module: 'Users', action: 'UPLOAD_APPOINTMENT', label: 'uploaded appointment order' }],

  ['/api/addDepartment', { module: 'Department', action: 'CREATE_DEPARTMENT', label: 'added department' }],
  ['/api/updateDept', { module: 'Department', action: 'UPDATE_DEPARTMENT', label: 'updated department' }],

  ['/api/addLocation', { module: 'Location', action: 'CREATE_LOCATION', label: 'added location' }],
  ['/api/updateLocation', { module: 'Location', action: 'UPDATE_LOCATION', label: 'updated location' }],
  ['/api/deleteLocation', { module: 'Location', action: 'DELETE_LOCATION', label: 'deleted location' }],
  ['/api/addSector', { module: 'Sector', action: 'CREATE_SECTOR', label: 'added sector' }],
  ['/api/updateSector', { module: 'Sector', action: 'UPDATE_SECTOR', label: 'updated sector' }],

  ['/api/satellite-images', { module: 'Satellite Images', action: 'SAVE_SATELLITE_IMAGE', label: 'saved satellite images' }],

  ['/api/addQuarter', { module: 'Quarter Master', action: 'CREATE_QUARTER', label: 'added a quarter master record' }],
  ['/api/updateQuarter', { module: 'Quarter Master', action: 'UPDATE_QUARTER', label: 'updated quarter record' }],
  ['/api/updateQuarterData', { module: 'Quarter Master', action: 'UPDATE_QUARTER', label: 'updated quarter master record' }],
  ['/api/updateQuarterAadhaar', { module: 'Quarter Master', action: 'UPDATE_QUARTER_AADHAAR', label: 'inserted Aadhaar number on quarter record' }],
  ['/api/vacateQuarter', { module: 'Quarter Master', action: 'VACATE_QUARTER', label: 'marked a quarter as vacant' }],
  ['/api/updatePhoto2', { module: 'Quarter Master', action: 'UPLOAD_QUARTER_PHOTO', label: 'uploaded quarter photo/document' }],
  ['/api/deleteQuarter', { module: 'Quarter Master', action: 'REQUEST_DELETE_QUARTER', label: 'submitted quarter deletion action' }],
  ['/api/reviewQuarterDeleteRequest', { module: 'Deletion Approval', action: 'REVIEW_QUARTER_DELETE', label: 'reviewed quarter deletion request' }],

  ['/api/applyQuarter', { module: 'Fresh Application', action: 'SUBMIT_APPLICATION', label: 'submitted a fresh quarter application' }],
  ['/api/acceptFreshQuarter', { module: 'Fresh Application', action: 'APPROVE_APPLICATION', label: 'approved fresh quarter application' }],
  ['/api/rejectFreshQuarter', { module: 'Fresh Application', action: 'REJECT_APPLICATION', label: 'rejected fresh quarter application' }],
  ['/api/verifiedFreshQuarter', { module: 'Fresh Application', action: 'VERIFY_APPLICATION', label: 'verified fresh quarter application' }],
  ['/api/allotedFreshQuarter', { module: 'Fresh Application', action: 'ALLOT_QUARTER', label: 'allotted fresh quarter' }],
  ['/api/updateFreshQuarter', { module: 'Fresh Application', action: 'UPDATE_ALLOTTED_QUARTER', label: 'updated allotted quarter on application' }],
  ['/api/updateQuarterAllotedPhoto', { module: 'Fresh Application', action: 'UPLOAD_ALLOTTED_PHOTO', label: 'uploaded allotted quarter photo/order' }],

  ['/api/quarterRenewalApply', { module: 'Quarter Renewal', action: 'START_RENEWAL', label: 'created quarter renewal draft' }],
  ['/api/uploadOrderFile', { module: 'Quarter Renewal', action: 'UPLOAD_RENEWAL_ORDER', label: 'uploaded renewal allotment order' }],
  ['/api/uploadSideOneImage', { module: 'Quarter Renewal', action: 'UPLOAD_RENEWAL_PHOTO', label: 'uploaded renewal side 1 photo' }],
  ['/api/uploadSideTwoImage', { module: 'Quarter Renewal', action: 'UPLOAD_RENEWAL_PHOTO', label: 'uploaded renewal side 2 photo' }],
  ['/api/uploadSideThreeImage', { module: 'Quarter Renewal', action: 'UPLOAD_RENEWAL_PHOTO', label: 'uploaded renewal side 3 photo' }],
  ['/api/uploadSideFourImage', { module: 'Quarter Renewal', action: 'UPLOAD_RENEWAL_PHOTO', label: 'uploaded renewal side 4 photo' }],
  ['/api/uploadQtrExtndImage', { module: 'Quarter Renewal', action: 'UPLOAD_RENEWAL_EXT_DOC', label: 'uploaded renewal extension document' }],
  ['/api/saveFinalForm', { module: 'Quarter Renewal', action: 'SUBMIT_RENEWAL', label: 'submitted final quarter renewal application' }],
  ['/api/acceptQuarterRenewal', { module: 'Quarter Renewal', action: 'APPROVE_RENEWAL', label: 'approved quarter renewal request' }],
  ['/api/rejectQuarterRenewal', { module: 'Quarter Renewal', action: 'REJECT_RENEWAL', label: 'rejected quarter renewal request' }],
  ['/api/uploadSignedCopy', { module: 'Quarter Renewal', action: 'UPLOAD_SIGNED_RENEWAL', label: 'uploaded signed renewal copy' }],
  ['/api/updateQuarterAllotment', { module: 'Quarter Renewal', action: 'UPDATE_RENEWAL', label: 'updated quarter allotment details' }],
  ['/api/updateQuarterForm', { module: 'Quarter Renewal', action: 'UPDATE_RENEWAL_FORM', label: 'updated renewal quarter form' }],

  ['/api/addEncroachment', { module: 'Encroachment', action: 'CREATE_ENCROACHMENT', label: 'added an encroachment record' }],
  ['/api/uploadEncImgOne', { module: 'Encroachment', action: 'UPLOAD_ENCROACHMENT_PHOTO', label: 'uploaded encroachment photo 1' }],
  ['/api/uploadEncImgTwo', { module: 'Encroachment', action: 'UPLOAD_ENCROACHMENT_PHOTO', label: 'uploaded encroachment photo 2' }],
  ['/api/uploadEncImgThree', { module: 'Encroachment', action: 'UPLOAD_ENCROACHMENT_PHOTO', label: 'uploaded encroachment photo 3' }],
  ['/api/uploadEncImgFour', { module: 'Encroachment', action: 'UPLOAD_ENCROACHMENT_PHOTO', label: 'uploaded encroachment photo 4' }],
  ['/api/uploadEncImgFive', { module: 'Encroachment', action: 'UPLOAD_ENCROACHMENT_PHOTO', label: 'uploaded encroachment photo 5' }],
  ['/api/updateEncroach', { module: 'Encroachment', action: 'UPDATE_ENCROACHMENT', label: 'updated encroachment record' }],
  ['/api/updateEncroachWithPhotos', { module: 'Encroachment', action: 'UPDATE_ENCROACHMENT_PHOTO', label: 'updated encroachment photo' }],
  ['/api/deleteEncroach', { module: 'Encroachment', action: 'REQUEST_DELETE_ENCROACHMENT', label: 'submitted encroachment deletion action' }],
  ['/api/reviewEncroachmentDeleteRequest', { module: 'Deletion Approval', action: 'REVIEW_ENCROACHMENT_DELETE', label: 'reviewed encroachment deletion request' }],

  ['/api/createCourtCase', { module: 'Court Cases', action: 'CREATE_COURT_CASE', label: 'created a court case' }],
  ['/api/updateCourtCase', { module: 'Court Cases', action: 'UPDATE_COURT_CASE', label: 'updated court case' }],
  ['/api/uploadCourtCase', { module: 'Court Cases', action: 'UPLOAD_COURT_CASE_DOC', label: 'uploaded court case document' }],
  ['/api/deleteCourtCase', { module: 'Court Cases', action: 'DELETE_COURT_CASE', label: 'deleted court case' }],

  ['/api/addNocPermission', { module: 'Certificates', action: 'APPLY_NOC_PROMOTION', label: 'submitted NOC (Promotion) request' }],
  ['/api/addNoAccomodation', { module: 'Certificates', action: 'APPLY_NON_ACCOMMODATION', label: 'submitted Non-Accommodation certificate request' }],
  ['/api/acceptNoAcco', { module: 'Certificates', action: 'APPROVE_NON_ACCOMMODATION', label: 'approved Non-Accommodation request' }],
  ['/api/rejectNoAcco', { module: 'Certificates', action: 'REJECT_NON_ACCOMMODATION', label: 'rejected Non-Accommodation request' }],

  ['/api/uploadAllotment', { module: 'Repair & Maintenance', action: 'UPLOAD_REPAIR_DOC', label: 'submitted repair request with allotment document' }],
  ['/api/uploadDoor', { module: 'Repair & Maintenance', action: 'UPLOAD_REPAIR_DOC', label: 'uploaded repair door photo' }],
  ['/api/uploadWindow', { module: 'Repair & Maintenance', action: 'UPLOAD_REPAIR_DOC', label: 'uploaded repair window photo' }],
  ['/api/uploadWall', { module: 'Repair & Maintenance', action: 'UPLOAD_REPAIR_DOC', label: 'uploaded repair wall photo' }],
  ['/api/uploadCeiling', { module: 'Repair & Maintenance', action: 'UPLOAD_REPAIR_DOC', label: 'uploaded repair ceiling photo' }],
  ['/api/uploadWiring', { module: 'Repair & Maintenance', action: 'UPLOAD_REPAIR_DOC', label: 'uploaded repair wiring photo' }],
  ['/api/uploadTank', { module: 'Repair & Maintenance', action: 'UPLOAD_REPAIR_DOC', label: 'uploaded repair tank photo' }],
  ['/api/uploadRoof', { module: 'Repair & Maintenance', action: 'UPLOAD_REPAIR_DOC', label: 'uploaded repair roof photo' }]
]);

const SENSITIVE_KEY_PATTERN = /^(pass(word)?|otp|token|jwt_token|authorization|secret|cookie|aadhaar(_number)?)$/i;

/**
 * Strip query string and normalize trailing slash for route matching.
 */
function normalizePath(originalUrl) {
  const pathOnly = String(originalUrl || '').split('?')[0];
  return pathOnly.length > 1 && pathOnly.endsWith('/') ? pathOnly.slice(0, -1) : pathOnly;
}

/**
 * Determine whether an incoming HTTP request should be automatically logged.
 */
function shouldLogRequest(method, originalUrl) {
  const upperMethod = String(method || '').toUpperCase();
  if (!MUTATING_METHODS.has(upperMethod)) {
    return false;
  }
  const cleanPath = normalizePath(originalUrl);
  if (!cleanPath.startsWith('/api')) {
    return false;
  }
  if (cleanPath.startsWith('/api/activity-logs')) {
    return false;
  }
  if (upperMethod === 'POST' && READ_ONLY_POST_PATHS.has(cleanPath)) {
    return false;
  }
  return true;
}

/**
 * Map HTTP method and path to a module name, action code, and human-readable label.
 */
function classifyRoute(method, originalUrl) {
  const cleanPath = normalizePath(originalUrl);
  const exact = EXACT_ROUTE_MAP.get(cleanPath);
  if (exact) {
    return exact;
  }

  if (cleanPath.startsWith('/api/satellite-images/') && String(method).toUpperCase() === 'DELETE') {
    return { module: 'Satellite Images', action: 'DELETE_SATELLITE_IMAGE', label: 'deleted satellite image set' };
  }

  const segment = cleanPath.replace(/^\/api\/?/, '').split('/')[0] || 'api';
  return {
    module: 'System',
    action: `${String(method).toUpperCase()}_${segment.toUpperCase()}`,
    label: `performed ${String(method).toUpperCase()} on ${cleanPath}`
  };
}

/**
 * Recursively redact sensitive keys and truncate large strings for safe storage.
 */
function sanitizeValue(value, depth = 0) {
  if (value === null || value === undefined) {
    return value;
  }
  if (depth > 4) {
    return '[TRUNCATED]';
  }
  if (typeof value === 'string') {
    return value.length > 500 ? `${value.slice(0, 500)}...` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map(item => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    const keys = Object.keys(value).slice(0, 40);
    for (const key of keys) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeValue(value[key], depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

/**
 * Extract bearer or header JWT token safely and decode its payload when valid.
 */
function decodeRequestToken(req) {
  let token = null;
  if (req.headers && req.headers.authorization) {
    const parts = String(req.headers.authorization).split(' ');
    token = parts.length === 2 && parts[0] === 'Bearer' ? parts[1] : req.headers.authorization;
  } else if (req.headers && req.headers['x-access-token']) {
    token = req.headers['x-access-token'];
  }
  if (!token) {
    return null;
  }
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return null;
  }
}

/**
 * Resolve actor metadata from req.user, JWT header, login response, or request payload.
 */
function resolveActor(req, responsePayload) {
  if (responsePayload && responsePayload.status === true && responsePayload.message && responsePayload.message.usr) {
    const usr = responsePayload.message.usr;
    return {
      actorId: usr.id || null,
      actorName: `${usr.f_name || ''} ${usr.l_name || ''}`.trim() || usr.email || usr.phone_no || null,
      actorRole: usr.accessKeyword === 'SuperAdmin' ? 'SuperAdmin' : (usr.role || null),
      actorEmail: usr.email || usr.phone_no || null
    };
  }

  const decoded = req.user || decodeRequestToken(req);
  if (decoded && decoded.id) {
    return {
      actorId: decoded.id,
      actorName: `${decoded.f_name || ''} ${decoded.l_name || ''}`.trim() || decoded.email || decoded.phone_no || null,
      actorRole: decoded.role || null,
      actorEmail: decoded.email || decoded.phone_no || null
    };
  }

  const body = req.body || {};
  const nested = body.requestObject && typeof body.requestObject === 'object' ? body.requestObject : {};
  const fallbackId = Number(nested.userId || nested.userID || body.userId || body.dbid) || null;
  return {
    actorId: fallbackId,
    actorName: nested.email || nested.phone_no || body.email || null,
    actorRole: null,
    actorEmail: nested.email || nested.phone_no || body.email || null
  };
}

/**
 * Extract a meaningful target record ID from URL params, request body, or response payload.
 */
function extractTargetId(req, responsePayload) {
  const params = req.params || {};
  const body = req.body || {};
  const nested = body.requestObject && typeof body.requestObject === 'object' ? body.requestObject : {};

  const candidates = [
    params.recordId,
    params.id,
    nested.requestId,
    nested.rqstId,
    nested.qId,
    nested.ID,
    nested.id,
    body.recordId,
    body.allotmentId,
    body.repairId,
    body.id,
    body.dbid,
    responsePayload && responsePayload.quarterId,
    responsePayload && responsePayload.id
  ];

  for (const val of candidates) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return null;
}

function buildUploadedFilesSummary(req) {
  if (req.file) {
    return [{ field: req.file.fieldname, filename: req.file.filename || req.file.originalname, size: req.file.size }];
  }
  if (req.files && typeof req.files === 'object') {
    const list = [];
    for (const field of Object.keys(req.files)) {
      const files = Array.isArray(req.files[field]) ? req.files[field] : [req.files[field]];
      files.forEach(file => {
        if (file) {
          list.push({ field, filename: file.filename || file.originalname, size: file.size });
        }
      });
    }
    return list;
  }
  return [];
}

function getClientIp(req) {
  const forwarded = req.headers && req.headers['x-forwarded-for'];
  if (forwarded) {
    return String(forwarded).split(',')[0].trim().slice(0, 64);
  }
  return String(req.ip || (req.connection && req.connection.remoteAddress) || '').slice(0, 64) || null;
}

function cleanStr(val) {
  if (val === undefined || val === null) return '';
  return String(val).trim();
}

function formatQuarterTag(obj) {
  const qNo = cleanStr(obj.qrtr_no || obj.qtr_no || obj.quarter_no);
  const qType = cleanStr(obj.qrtr_type || obj.type);
  if (qNo && qType) return `Quarter No. ${qNo} (${qType})`;
  if (qNo) return `Quarter No. ${qNo}`;
  if (qType) return `Quarter Type ${qType}`;
  return '';
}

const DESCRIPTION_BUILDERS = {
  '/api/authenticate': ({ actorLabel, payload, isFailed, errorMsg }) => {
    const identifier = cleanStr(payload.email)
      ? `email ${cleanStr(payload.email)}`
      : (cleanStr(payload.phone_no) ? `mobile ${cleanStr(payload.phone_no)}` : 'credentials');
    if (isFailed) {
      return `Failed login attempt using ${identifier}${errorMsg ? `: ${errorMsg}` : '.'}`;
    }
    return `${actorLabel} signed into the portal using ${identifier}.`;
  },
  '/api/sendOtp': ({ payload }) => `Login OTP requested for ${cleanStr(payload.email) || cleanStr(payload.phone_no) || 'user'}.`,
  '/api/sendEmailOtp': ({ payload }) => `Email verification OTP requested for ${cleanStr(payload.email) || 'user'}.`,
  '/api/sendMobileOtp': ({ payload }) => `Mobile verification OTP requested for ${cleanStr(payload.phone_no) || 'user'}.`,
  '/api/verifyEmail': ({ payload }) => `Verified email ${cleanStr(payload.email) || 'address'}.`,
  '/api/verifyPhone': ({ payload }) => `Verified mobile number ${cleanStr(payload.phone_no) || ''}.`.trim(),
  '/api/verifyAadhaar': () => 'Verified Aadhaar number.',

  '/api/createUser': ({ payload, targetId }) => {
    const fullName = `${cleanStr(payload.f_name)} ${cleanStr(payload.l_name)}`.trim() || 'new user';
    const contact = cleanStr(payload.email) || cleanStr(payload.phone_no);
    return `Created user account for ${fullName}${contact ? ` (${contact})` : ''}${targetId ? ` [User ID: ${targetId}]` : ''}.`;
  },
  '/api/updateUserData': ({ actorLabel, payload, targetId }) => {
    const fullName = `${cleanStr(payload.f_name)} ${cleanStr(payload.l_name)}`.trim();
    return `${actorLabel} updated profile details${fullName ? ` for ${fullName}` : ''}${targetId ? ` [User ID: ${targetId}]` : ''}.`;
  },
  '/api/updateQuarterRequest': ({ actorLabel, payload }) => {
    const fullName = `${cleanStr(payload.f_name)} ${cleanStr(payload.l_name)}`.trim();
    return `${actorLabel} updated applicant profile details${fullName ? ` for ${fullName}` : ''}${payload.user_id ? ` [User ID: ${payload.user_id}]` : ''}.`;
  },

  '/api/addDepartment': ({ actorLabel, reqBody }) => `Department '${cleanStr(reqBody.requestObject) || 'new'}' was added by ${actorLabel}.`,
  '/api/updateDept': ({ actorLabel, payload }) => `${actorLabel} updated department #${cleanStr(payload.ID) || '?'} to '${cleanStr(payload.dept_name)}'.`,

  '/api/addLocation': ({ actorLabel, reqBody }) => `${actorLabel} added location '${cleanStr(reqBody.requestObject) || 'new'}'.`,
  '/api/updateLocation': ({ actorLabel, payload }) => `${actorLabel} updated location #${cleanStr(payload.ID || payload.id) || '?'} (${cleanStr(payload.loc_name) || 'details updated'}).`,
  '/api/deleteLocation': ({ actorLabel, payload }) => `${actorLabel} deleted location #${cleanStr(payload.ID || payload.id) || '?'}.`,

  '/api/addSector': ({ actorLabel, payload }) => `${actorLabel} added sector '${cleanStr(payload.sector_name)}' under location ID ${cleanStr(payload.loc_name) || '?'}.`,
  '/api/updateSector': ({ actorLabel, payload }) => `${actorLabel} updated sector #${cleanStr(payload.ID || payload.id) || '?'} to '${cleanStr(payload.sctr_name)}'.`,

  '/api/satellite-images': ({ actorLabel, payload, files, targetId }) => {
    const count = files.length;
    return `${actorLabel} saved ${count || 'updated'} satellite image(s) for Location ID ${cleanStr(payload.locationId) || '?'}, Sector ID ${cleanStr(payload.sectorId) || '?'}${targetId ? ` [Record ID: ${targetId}]` : ''}.`;
  },

  '/api/addQuarter': ({ actorLabel, payload, targetId }) => {
    const qTag = formatQuarterTag(payload);
    const allottee = cleanStr(payload.allottee_name);
    const desig = cleanStr(payload.designation);
    return `${actorLabel} added ${qTag || 'a new quarter'}${allottee ? ` for allottee ${allottee}` : ''}${desig ? ` (${desig})` : ''}${targetId ? ` [Quarter ID: ${targetId}]` : ''}.`;
  },
  '/api/updateQuarter': ({ actorLabel, payload, targetId }) => {
    const qTag = formatQuarterTag(payload);
    const allottee = cleanStr(payload.allottee_name);
    return `${actorLabel} updated ${qTag || 'quarter'}${allottee ? ` for allottee ${allottee}` : ''}${targetId ? ` [Quarter ID: ${targetId}]` : ''}.`;
  },
  '/api/updateQuarterData': ({ actorLabel, payload, targetId }) => {
    const qTag = formatQuarterTag(payload);
    const allottee = cleanStr(payload.allottee_name);
    return `${actorLabel} updated quarter master ${qTag || 'record'}${allottee ? ` (Allottee: ${allottee})` : ''}${targetId ? ` [Quarter ID: ${targetId}]` : ''}.`;
  },
  '/api/updateQuarterAadhaar': ({ actorLabel, payload }) => {
    const source = payload.table_from === 'data2' ? 'Quarter Renewal' : (payload.table_from === 'data3' ? 'Fresh Application' : 'Quarter Master');
    const idLabel = cleanStr(payload.id) || '?';
    return `${actorLabel} inserted Aadhaar number for ${source} (ID ${idLabel}).`;
  },
  '/api/vacateQuarter': ({ actorLabel, payload }) => {
    const source = payload.table_from === 'data2' ? 'Quarter Renewal' : (payload.table_from === 'data3' ? 'Fresh Application' : 'Quarter Master');
    const idLabel = cleanStr(payload.id || payload.historyId) || '?';
    const dateStr = cleanStr(payload.vacated_at || payload.vacated_date);
    return `${actorLabel} marked quarter as Vacant for ${source} (ID ${idLabel})${dateStr ? ` on ${dateStr}` : ''}.`;
  },
  '/api/updatePhoto2': ({ actorLabel, payload, files }) => {
    const fileLabel = files[0] ? ` (${files[0].filename})` : '';
    return `${actorLabel} uploaded ${cleanStr(payload.photo_number) || 'photo'}${fileLabel} for Quarter ID ${cleanStr(payload.dbid) || '?'}.`;
  },
  '/api/deleteQuarter': ({ actorLabel, payload }) => {
    if (payload.approvedRequestId) {
      return `${actorLabel} executed approved deletion on ${cleanStr(payload.table_from) || 'quarter'} record #${cleanStr(payload.qId) || '?'}.`;
    }
    return `${actorLabel} requested deletion of ${cleanStr(payload.table_from) || 'quarter'} record #${cleanStr(payload.qId) || '?'} for SuperAdmin approval.`;
  },
  '/api/reviewQuarterDeleteRequest': ({ actorLabel, payload }) =>
    `${actorLabel} ${cleanStr(payload.decision).toLowerCase() || 'reviewed'} quarter deletion request #${cleanStr(payload.requestId) || '?'}.`,

  '/api/applyQuarter': ({ actorLabel, payload }) =>
    `${actorLabel} submitted a fresh quarter application${payload.reference_no ? ` (Ref: ${payload.reference_no})` : ''}${payload.apply_place ? ` from ${payload.apply_place}` : ''}.`,
  '/api/verifiedFreshQuarter': ({ actorLabel, payload }) =>
    `${actorLabel} marked fresh quarter application #${cleanStr(payload.rqstId) || '?'} as Verified${payload.startDate ? ` on ${payload.startDate}` : ''}.`,
  '/api/acceptFreshQuarter': ({ actorLabel, payload }) =>
    `${actorLabel} approved fresh quarter application #${cleanStr(payload.rqstId) || '?'}${payload.remark ? ` — Remark: ${payload.remark}` : ''}.`,
  '/api/rejectFreshQuarter': ({ actorLabel, payload }) =>
    `${actorLabel} rejected fresh quarter application #${cleanStr(payload.rqstId) || '?'}${payload.remark ? ` — Reason: ${payload.remark}` : ''}.`,
  '/api/allotedFreshQuarter': ({ actorLabel, payload }) =>
    `${actorLabel} allotted a quarter for fresh application #${cleanStr(payload.rqstId) || '?'}${payload.allottedDate ? ` (Allotted Date: ${payload.allottedDate})` : ''}.`,
  '/api/updateFreshQuarter': ({ actorLabel, payload, targetId }) => {
    const qTag = formatQuarterTag(payload);
    return `${actorLabel} updated allotted application #${targetId || '?'} with ${qTag || 'quarter details'}.`;
  },
  '/api/updateQuarterAllotedPhoto': ({ actorLabel, payload, files }) => {
    const fileLabel = files[0] ? ` (${files[0].filename})` : '';
    return `${actorLabel} uploaded ${cleanStr(payload.photo_number) || 'document'}${fileLabel} for allotted application #${cleanStr(payload.dbid) || '?'}.`;
  },

  '/api/quarterRenewalApply': ({ actorLabel, payload, targetId }) => {
    const qTag = formatQuarterTag(payload);
    return `${actorLabel} started a quarter renewal application for ${qTag || 'quarter'}${targetId ? ` [Renewal ID: ${targetId}]` : ''}.`;
  },
  '/api/saveFinalForm': ({ actorLabel, payload }) =>
    `${actorLabel} submitted the final quarter renewal application${payload.reference_no ? ` (Ref: ${payload.reference_no})` : ''}.`,
  '/api/acceptQuarterRenewal': ({ actorLabel, payload }) =>
    `${actorLabel} approved quarter renewal request #${cleanStr(payload.rqstId) || '?'}${payload.startDate && payload.renewalDate ? ` (Valid: ${payload.startDate} to ${payload.renewalDate})` : ''}${payload.remark ? ` — Remark: ${payload.remark}` : ''}.`,
  '/api/rejectQuarterRenewal': ({ actorLabel, payload }) =>
    `${actorLabel} rejected quarter renewal request #${cleanStr(payload.rqstId) || '?'}${payload.remark ? ` — Reason: ${payload.remark}` : ''}.`,
  '/api/uploadSignedCopy': ({ actorLabel, payload, files }) =>
    `${actorLabel} uploaded signed renewal order${files[0] ? ` (${files[0].filename})` : ''} for allotment #${cleanStr(payload.allotmentId) || '?'}.`,
  '/api/updateQuarterAllotment': ({ actorLabel, payload, targetId }) =>
    `${actorLabel} updated quarter allotment #${targetId || '?'}${formatQuarterTag(payload) ? ` (${formatQuarterTag(payload)})` : ''}.`,
  '/api/updateQuarterForm': ({ actorLabel, payload, targetId }) =>
    `${actorLabel} updated renewal form #${targetId || '?'}${formatQuarterTag(payload) ? ` (${formatQuarterTag(payload)})` : ''}.`,

  '/api/addEncroachment': ({ actorLabel, payload, targetId }) => {
    const qTag = formatQuarterTag(payload);
    const encroacher = cleanStr(payload.name_of_encroacher);
    return `${actorLabel} reported encroachment${qTag ? ` on ${qTag}` : ''}${encroacher ? ` (Encroacher: ${encroacher})` : ''}${targetId ? ` [Record ID: ${targetId}]` : ''}.`;
  },
  '/api/updateEncroach': ({ actorLabel, payload, targetId }) => {
    const qTag = formatQuarterTag(payload);
    return `${actorLabel} updated encroachment record #${targetId || '?'}${qTag ? ` (${qTag})` : ''}.`;
  },
  '/api/deleteEncroach': ({ actorLabel, payload }) => {
    if (payload.approvedRequestId) {
      return `${actorLabel} executed approved deletion of encroachment record #${cleanStr(payload.qId) || '?'}.`;
    }
    return `${actorLabel} requested deletion of encroachment record #${cleanStr(payload.qId) || '?'} for SuperAdmin approval.`;
  },
  '/api/reviewEncroachmentDeleteRequest': ({ actorLabel, payload }) =>
    `${actorLabel} ${cleanStr(payload.decision).toLowerCase() || 'reviewed'} encroachment deletion request #${cleanStr(payload.requestId) || '?'}.`,

  '/api/createCourtCase': ({ actorLabel, payload, targetId }) => {
    const req1 = payload.req1 || payload;
    const caseNo = cleanStr(req1.case_no);
    const qNo = cleanStr(req1.qtr_no || req1.qrtr_no);
    return `${actorLabel} created court case${caseNo ? ` ${caseNo}` : ''}${qNo ? ` for Quarter No. ${qNo}` : ''}${targetId ? ` [Case ID: ${targetId}]` : ''}.`;
  },
  '/api/updateCourtCase': ({ actorLabel, payload, targetId }) =>
    `${actorLabel} updated court case${payload.case_no ? ` ${payload.case_no}` : ''} #${targetId || '?'}${payload.case_status ? ` (Status: ${payload.case_status})` : ''}.`,
  '/api/uploadCourtCase': ({ actorLabel, payload, files }) =>
    `${actorLabel} uploaded court case document${files[0] ? ` (${files[0].filename})` : ''} for Case ID ${cleanStr(payload.dbid) || '?'}.`,
  '/api/deleteCourtCase': ({ actorLabel, targetId }) =>
    `${actorLabel} deleted court case #${targetId || '?'}.`,

  '/api/addNocPermission': ({ actorLabel, payload }) =>
    `${actorLabel} submitted an NOC (Promotion) application${payload.referenceNo ? ` (Ref: ${payload.referenceNo})` : ''}.`,
  '/api/addNoAccomodation': ({ actorLabel, payload }) =>
    `${actorLabel} submitted a Non-Accommodation certificate application${payload.referenceNo ? ` (Ref: ${payload.referenceNo})` : ''}.`,
  '/api/acceptNoAcco': ({ actorLabel, payload }) =>
    `${actorLabel} approved Non-Accommodation request #${cleanStr(payload.rqstId) || '?'}${payload.remark ? ` — Remark: ${payload.remark}` : ''}.`,
  '/api/rejectNoAcco': ({ actorLabel, payload }) =>
    `${actorLabel} rejected Non-Accommodation request #${cleanStr(payload.rqstId) || '?'}${payload.remark ? ` — Reason: ${payload.remark}` : ''}.`
};

/**
 * Build a clear, human-readable sentence explaining the action, actor, and key fields.
 */
function buildActivityDescription({ cleanPath, method, routeInfo, actor, req, targetId, files, isFailed, responsePayload }) {
  const actorLabel = actor.actorName || actor.actorEmail || (actor.actorId ? `User #${actor.actorId}` : 'A user');
  const reqBody = req.body && typeof req.body === 'object' ? req.body : {};
  const payload = reqBody.requestObject && typeof reqBody.requestObject === 'object' ? reqBody.requestObject : reqBody;
  const errorMsg = responsePayload && typeof responsePayload === 'object' ? cleanStr(responsePayload.message) : '';

  if (cleanPath.startsWith('/api/satellite-images/') && String(method).toUpperCase() === 'DELETE') {
    const base = `${actorLabel} deleted satellite image set #${targetId || '?'}.`;
    return isFailed ? `${base} Failed${errorMsg ? `: ${errorMsg}` : '.'}` : base;
  }

  const builder = DESCRIPTION_BUILDERS[cleanPath];
  if (builder) {
    const message = builder({ actorLabel, reqBody, payload, targetId, files, isFailed, errorMsg });
    if (isFailed && cleanPath !== '/api/authenticate') {
      return `${message} Failed${errorMsg ? `: ${errorMsg}` : '.'}`;
    }
    return message;
  }

  const fileNote = files.length ? ` (File: ${files.map(f => f.filename).join(', ')})` : '';
  const targetNote = targetId ? ` [Target ID: ${targetId}]` : '';
  const base = `${actorLabel} ${routeInfo.label}${fileNote}${targetNote}.`;
  return isFailed ? `${base} Failed${errorMsg ? `: ${errorMsg}` : '.'}` : base;
}

/**
 * Persist an activity log entry without allowing logging failures to break requests.
 */
async function recordActivity(activityLogModel, entry) {
  if (!activityLogModel || !entry) {
    return null;
  }
  try {
    return await activityLogModel.create(entry);
  } catch (err) {
    console.error('[activityLogger] Failed to record activity log:', err.message || err);
    return null;
  }
}

/**
 * Express middleware that intercepts mutating API calls and logs them after response finishes.
 */
function createActivityLoggerMiddleware(models) {
  return function activityLoggerMiddleware(req, res, next) {
    if (!shouldLogRequest(req.method, req.originalUrl)) {
      return next();
    }

    let responsePayload = null;
    const originalSend = res.send.bind(res);
    const originalJson = res.json.bind(res);

    res.send = function captureSend(body) {
      if (body && typeof body === 'object' && !Buffer.isBuffer(body)) {
        responsePayload = body;
      } else if (typeof body === 'string') {
        try {
          responsePayload = JSON.parse(body);
        } catch (err) {
          responsePayload = null;
        }
      }
      return originalSend(body);
    };

    res.json = function captureJson(body) {
      responsePayload = body;
      return originalJson(body);
    };

    res.on('finish', () => {
      const cleanPath = normalizePath(req.originalUrl);
      const routeInfo = classifyRoute(req.method, cleanPath);
      const actor = resolveActor(req, responsePayload);
      const targetId = extractTargetId(req, responsePayload);
      const httpStatus = res.statusCode || 200;
      const failedByStatus = httpStatus >= 400;
      const failedByBody = Boolean(responsePayload && typeof responsePayload === 'object' && responsePayload.status === false);
      const isFailed = failedByStatus || failedByBody;
      const outcome = isFailed ? 'Failed' : 'Success';
      const status = (httpStatus === 401 || httpStatus === 403 || (cleanPath === '/api/authenticate' && isFailed))
        ? 'Flagged'
        : 'Logged';

      const files = buildUploadedFilesSummary(req);
      const metadataObj = {
        params: sanitizeValue(req.params || {}),
        body: sanitizeValue(req.body || {}),
        ...(files.length ? { files } : {}),
        ...(isFailed && responsePayload && responsePayload.message ? { error: sanitizeValue(responsePayload.message) } : {})
      };

      const description = buildActivityDescription({
        cleanPath,
        method: req.method,
        routeInfo,
        actor,
        req,
        targetId,
        files,
        isFailed,
        responsePayload
      });

      recordActivity(models.activityLog, {
        actorId: actor.actorId,
        actorName: actor.actorName,
        actorRole: actor.actorRole,
        actorEmail: actor.actorEmail,
        module: routeInfo.module,
        action: routeInfo.action,
        source: 'Auto',
        method: String(req.method || '').toUpperCase(),
        endpoint: cleanPath,
        targetId,
        description,
        metadata: JSON.stringify(metadataObj),
        status,
        outcome,
        httpStatus,
        ipAddress: getClientIp(req)
      });
    });

    return next();
  };
}

module.exports = {
  normalizePath,
  shouldLogRequest,
  classifyRoute,
  sanitizeValue,
  resolveActor,
  extractTargetId,
  buildActivityDescription,
  recordActivity,
  createActivityLoggerMiddleware
};
