'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tables = await queryInterface.showAllTables();
    const tableSet = new Set(tables.map((t) => (typeof t === 'string' ? t : Object.values(t)[0]).toLowerCase()));

    if (!tableSet.has('quarter_units')) {
      await queryInterface.createTable('quarter_units', {
        id: {
          type: Sequelize.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          allowNull: false,
        },
        locationId: {
          type: Sequelize.INTEGER,
          allowNull: true,
        },
        sectorId: {
          type: Sequelize.INTEGER,
          allowNull: true,
        },
        qrtr_no: {
          type: Sequelize.STRING,
          allowNull: false,
        },
        qrtr_type: {
          type: Sequelize.STRING,
          allowNull: false,
        },
        normalized_qrtr_no: {
          type: Sequelize.STRING,
          allowNull: false,
        },
        normalized_type: {
          type: Sequelize.STRING,
          allowNull: false,
        },
        qrtr_longitude: Sequelize.STRING,
        qrtr_letitude: Sequelize.STRING,
        gMapLink: Sequelize.STRING,
        photo_1: Sequelize.STRING,
        photo_2: Sequelize.STRING,
        photo_3: Sequelize.STRING,
        photo_4: Sequelize.STRING,
        photo_5: Sequelize.STRING,
        photo_6: Sequelize.STRING,
        photo_7: Sequelize.STRING,
        photo_8: Sequelize.STRING,
        occupancy_status: {
          type: Sequelize.STRING(20),
          allowNull: false,
          defaultValue: 'Occupied',
        },
        current_history_id: {
          type: Sequelize.INTEGER,
          allowNull: true,
        },
        status: {
          type: Sequelize.STRING(10),
          allowNull: false,
          defaultValue: '1',
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        },
      });

      await queryInterface.addIndex(
        'quarter_units',
        ['locationId', 'sectorId', 'normalized_type', 'normalized_qrtr_no'],
        { unique: true, name: 'uniq_quarter_units_identity' }
      );
      await queryInterface.addIndex('quarter_units', ['status', 'occupancy_status'], {
        name: 'idx_quarter_units_occupancy',
      });
      await queryInterface.addIndex('quarter_units', ['current_history_id'], {
        name: 'idx_quarter_units_current_history',
      });
    }

    if (!tableSet.has('quarter_histories')) {
      await queryInterface.createTable('quarter_histories', {
        id: {
          type: Sequelize.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          allowNull: false,
        },
        quarterUnitId: {
          type: Sequelize.INTEGER,
          allowNull: true,
        },
        source_type: {
          type: Sequelize.STRING(20),
          allowNull: false,
        },
        source_record_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
        },
        userId: {
          type: Sequelize.INTEGER,
          allowNull: true,
        },
        allottee_name: Sequelize.STRING,
        aadhaar_number: {
          type: Sequelize.STRING(20),
          allowNull: true,
        },
        aadhaar_doc: Sequelize.STRING,
        dob: {
          type: Sequelize.DATEONLY,
          allowNull: true,
        },
        designation: Sequelize.STRING,
        departmentId: {
          type: Sequelize.INTEGER,
          allowNull: true,
        },
        allotment_order: Sequelize.STRING,
        allotted_date: {
          type: Sequelize.DATEONLY,
          allowNull: true,
        },
        vacated_date: {
          type: Sequelize.DATEONLY,
          allowNull: true,
        },
        vacant_remark: Sequelize.TEXT,
        is_current: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        },
        status: {
          type: Sequelize.STRING(10),
          allowNull: false,
          defaultValue: '1',
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        },
      });

      await queryInterface.addIndex(
        'quarter_histories',
        ['quarterUnitId', 'is_current', 'status'],
        { name: 'idx_qh_unit_current' }
      );
      await queryInterface.addIndex('quarter_histories', ['source_type', 'source_record_id'], {
        unique: true,
        name: 'uniq_qh_source_record',
      });
      await queryInterface.addIndex(
        'quarter_histories',
        ['aadhaar_number', 'is_current', 'status'],
        { name: 'idx_qh_aadhaar_current' }
      );
      await queryInterface.addIndex('quarter_histories', ['userId'], {
        name: 'idx_qh_user',
      });
    }

    const appCols = await queryInterface.describeTable('applications');
    if (!appCols.quarterUnitId) {
      await queryInterface.addColumn('applications', 'quarterUnitId', {
        type: Sequelize.INTEGER,
        allowNull: true,
        defaultValue: null,
      });
    }

    const allotCols = await queryInterface.describeTable('quarterAllotments');
    if (!allotCols.quarterUnitId) {
      await queryInterface.addColumn('quarterAllotments', 'quarterUnitId', {
        type: Sequelize.INTEGER,
        allowNull: true,
        defaultValue: null,
      });
    }
  },

  down: async (queryInterface) => {
    const allotCols = await queryInterface.describeTable('quarterAllotments');
    if (allotCols.quarterUnitId) {
      await queryInterface.removeColumn('quarterAllotments', 'quarterUnitId');
    }

    const appCols = await queryInterface.describeTable('applications');
    if (appCols.quarterUnitId) {
      await queryInterface.removeColumn('applications', 'quarterUnitId');
    }

    const tables = await queryInterface.showAllTables();
    const tableSet = new Set(tables.map((t) => (typeof t === 'string' ? t : Object.values(t)[0]).toLowerCase()));
    if (tableSet.has('quarter_histories')) {
      await queryInterface.dropTable('quarter_histories');
    }
    if (tableSet.has('quarter_units')) {
      await queryInterface.dropTable('quarter_units');
    }
  },
};
