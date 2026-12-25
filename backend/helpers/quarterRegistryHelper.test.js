'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  resolveDocPath,
  findOrRegisterQuarterUnit,
  vacateOccupancy,
  fetchQuarterUnitsOverview,
} = require('./quarterRegistryHelper');
const { backfillQuarterRegistry } = require('./quarterBackfill');

function createInMemoryRegistryModels({ quarters = [], allotments = [], applications = [] } = {}) {
  let unitSeq = 1;
  let histSeq = 1;
  const units = [];
  const histories = [];

  const matchesWhere = (row, where = {}) =>
    Object.entries(where).every(([k, v]) => String(row[k] ?? '') === String(v ?? ''));

  const quarterUnit = {
    findOne: async ({ where } = {}) => {
      const found = units.find((u) => matchesWhere(u, where));
      return found ? { ...found } : null;
    },
    findByPk: async (id) => {
      const found = units.find((u) => String(u.id) === String(id));
      return found ? { ...found } : null;
    },
    create: async (vals) => {
      const row = { id: unitSeq++, ...vals };
      units.push(row);
      return { get: () => ({ ...row }), ...row };
    },
    update: async (vals, { where } = {}) => {
      let count = 0;
      for (const u of units) {
        if (matchesWhere(u, where)) {
          Object.assign(u, vals);
          count += 1;
        }
      }
      return [count];
    },
  };

  const quarterHistory = {
    findOne: async ({ where } = {}) => {
      const found = histories.find((h) => matchesWhere(h, where));
      return found ? { ...found } : null;
    },
    findByPk: async (id) => {
      const found = histories.find((h) => String(h.id) === String(id));
      return found ? { ...found } : null;
    },
    findAll: async ({ where } = {}) => {
      let rows = histories.filter((h) => matchesWhere(h, where));
      rows = rows.sort((a, b) => b.id - a.id);
      return rows.map((r) => ({ ...r }));
    },
    create: async (vals) => {
      const row = { id: histSeq++, ...vals };
      histories.push(row);
      return { get: () => ({ ...row }), ...row };
    },
    update: async (vals, { where } = {}) => {
      let count = 0;
      for (const h of histories) {
        const match = Object.entries(where || {}).every(([k, v]) => {
          if (v && typeof v === 'object') {
            const symbols = Object.getOwnPropertySymbols(v);
            if (symbols.length > 0) {
              return v[symbols[0]].map(String).includes(String(h[k]));
            }
          }
          return String(h[k] ?? '') === String(v ?? '');
        });
        if (match) {
          Object.assign(h, vals);
          count += 1;
        }
      }
      return [count];
    },
  };

  return {
    units,
    histories,
    quarterUnit,
    quarterHistory,
    quarter: {
      findAll: async () => quarters,
    },
    quarterAllotment: {
      findAll: async () => allotments,
      update: async () => [1],
    },
    application: {
      findAll: async () => applications,
      update: async () => [1],
    },
  };
}

test('resolveDocPath normalizes legacy filenames without duplicating folders', () => {
  assert.equal(resolveDocPath('AO_1.pdf', 'data1', null), 'quarter_user/AO_1.pdf');
  assert.equal(resolveDocPath('quarter_user/AO_1.pdf', 'data1', null), 'quarter_user/AO_1.pdf');
  assert.equal(resolveDocPath('ADHAR.jpg', 'data2', 45), 'user/45_/ADHAR.jpg');
  assert.equal(resolveDocPath('user/45_/ADHAR.jpg', 'data3', 45), 'user/45_/ADHAR.jpg');
  assert.equal(resolveDocPath('', 'data1', null), '');
});

test('findOrRegisterQuarterUnit creates, blocks Occupied, allows after Vacant, and preserves history', async () => {
  const models = createInMemoryRegistryModels();

  // 1. Auto-register brand new quarter
  const firstReg = await findOrRegisterQuarterUnit(models, {
    loc_id: 1,
    sec_id: 2,
    qrtr_type: 'type iii',
    qrtr_no: ' 12 ',
  });
  assert.equal(firstReg.conflict, false);
  assert.equal(firstReg.created, true);
  assert.equal(firstReg.unit.normalized_type, 'TYPE III');
  assert.equal(firstReg.unit.normalized_qrtr_no, '12');

  const h1 = await models.quarterHistory.create({
    quarterUnitId: firstReg.unit.id,
    source_type: 'data1',
    source_record_id: 101,
    allottee_name: 'Old Occupant',
    aadhaar_number: '111122223333',
    is_current: true,
    status: '1',
  });
  await models.quarterUnit.update({ current_history_id: h1.id }, { where: { id: firstReg.unit.id } });

  // 2. Second allottee blocked while Occupied
  const dupAttempt = await findOrRegisterQuarterUnit(models, {
    loc_id: 1,
    sec_id: 2,
    qrtr_type: 'TYPE III',
    qrtr_no: '12',
  });
  assert.equal(dupAttempt.conflict, true);
  assert.match(dupAttempt.message, /Mark it Vacant first/);

  // 3. Vacate first occupant
  const badDateVacate = await vacateOccupancy(models, {
    historyId: h1.id,
    vacated_at: '',
  });
  assert.equal(badDateVacate.httpStatus, 400);

  const vacateRes = await vacateOccupancy(models, {
    historyId: h1.id,
    vacated_at: '2026-12-01',
    vacant_remark: 'Transferred out',
  });
  assert.equal(vacateRes.httpStatus, 200);
  assert.equal(vacateRes.occupancy_status, 'Vacant');
  assert.equal(models.histories[0].is_current, false);
  assert.equal(models.histories[0].vacated_date, '2026-12-01');

  // 4. Re-vacating blocked cleanly
  const revacateRes = await vacateOccupancy(models, {
    historyId: h1.id,
    vacated_at: '2026-12-02',
  });
  assert.equal(revacateRes.httpStatus, 400);

  // 5. Re-allot to a new occupant reuses the same quarterUnitId and preserves old history
  const secondReg = await findOrRegisterQuarterUnit(models, {
    loc_id: 1,
    sec_id: 2,
    qrtr_type: 'TYPE III',
    qrtr_no: '12',
  });
  assert.equal(secondReg.conflict, false);
  assert.equal(secondReg.created, false);
  assert.equal(secondReg.unit.id, firstReg.unit.id);
  assert.equal(secondReg.unit.occupancy_status, 'Occupied');
});

test('backfillQuarterRegistry is idempotent and handles blank-key applications cleanly', async () => {
  const models = createInMemoryRegistryModels({
    quarters: [
      {
        id: 10,
        locationId: 1,
        sectorId: 5,
        qrtr_type: 'TYPE II',
        qrtr_no: '7',
        allottee_name: 'Alice',
        aadhaar_number: '111122223333',
        aadhaar_doc: 'doc1.pdf',
      },
    ],
    allotments: [
      {
        id: 20,
        userId: 88,
        locationId: 2,
        sectorId: 6,
        qrtr_type: 'TYPE IV',
        qrtr_no: '3',
        photo_1: 'side1.jpg',
        'user.id': 88,
        'user.f_name': 'Bob',
        'user.l_name': 'Ray',
        'user.adhar': 'bob_aadhaar.jpg',
      },
    ],
    applications: [
      {
        id: 30,
        userId: 99,
        locationId: null,
        sectorId: null,
        qrtr_type: null,
        qrtr_no: null,
        'user.id': 99,
        'user.f_name': 'Charlie',
        'user.l_name': 'Das',
      },
    ],
  });

  const firstRun = await backfillQuarterRegistry(models);
  assert.equal(firstRun.unitsCreated, 2);
  assert.equal(firstRun.blankKeyHistories, 1);
  assert.equal(firstRun.historiesSynced, 3);
  assert.equal(models.units.length, 2);
  assert.equal(models.histories.length, 3);
  assert.equal(models.histories[0].aadhaar_doc, 'quarter_user/doc1.pdf');
  assert.equal(models.histories[1].aadhaar_doc, 'user/88_/bob_aadhaar.jpg');
  assert.equal(models.histories[2].quarterUnitId, null);

  const secondRun = await backfillQuarterRegistry(models);
  assert.equal(secondRun.unitsCreated, 0);
  assert.equal(models.units.length, 2);
  assert.equal(models.histories.length, 3);
});

test('fetchQuarterUnitsOverview returns one row per physical unit with occupant counts', async () => {
  const overview = await fetchQuarterUnitsOverview({
    quarterUnit: {
      findAll: async () => [
        { id: 1, locationId: 10, sectorId: 20, qrtr_type: 'TYPE II', qrtr_no: '5', occupancy_status: 'Vacant', status: '1' },
        { id: 2, locationId: 10, sectorId: 20, qrtr_type: 'TYPE III', qrtr_no: '8', occupancy_status: 'Occupied', status: '1' },
      ],
    },
    quarterHistory: {
      findAll: async () => [
        { id: 11, quarterUnitId: 1, source_type: 'data1', allottee_name: 'Past Occupant', is_current: false, vacated_date: '2026-11-10', status: '1' },
        { id: 12, quarterUnitId: 2, source_type: 'data3', userId: 44, 'user.id': 44, 'user.f_name': 'New', 'user.l_name': 'Allottee', is_current: true, status: '1' },
        { id: 10, quarterUnitId: 2, source_type: 'data1', allottee_name: 'First Occupant', is_current: false, vacated_date: '2026-10-01', status: '1' },
      ],
    },
    location: { findAll: async () => [{ id: 10, loc_name: 'Itanagar' }] },
    sector: { findAll: async () => [{ id: 20, sctr_name: 'C-Sector' }] },
    department: { findAll: async () => [] },
  });

  assert.equal(overview.length, 2);
  assert.equal(overview[0].quarter_unit_id, 1);
  assert.equal(overview[0].is_vacant, true);
  assert.equal(overview[0].history_count, 1);
  assert.equal(overview[0].past_count, 1);
  assert.equal(overview[0].current_allottee, 'Past Occupant');

  assert.equal(overview[1].quarter_unit_id, 2);
  assert.equal(overview[1].is_vacant, false);
  assert.equal(overview[1].history_count, 2);
  assert.equal(overview[1].past_count, 1);
  assert.equal(overview[1].current_allottee, 'New Allottee');
});
