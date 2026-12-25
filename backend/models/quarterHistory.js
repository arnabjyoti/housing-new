'use strict';

module.exports = (sequelize, type) => {
  const quarterHistory = sequelize.define(
    'quarterHistory',
    {
      id: {
        type: type.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      quarterUnitId: {
        type: type.INTEGER,
        allowNull: true,
      },
      source_type: {
        type: type.STRING(20),
        allowNull: false,
      },
      source_record_id: {
        type: type.INTEGER,
        allowNull: false,
      },
      userId: {
        type: type.INTEGER,
        allowNull: true,
      },
      allottee_name: type.STRING,
      aadhaar_number: {
        type: type.STRING(20),
        allowNull: true,
      },
      aadhaar_doc: type.STRING,
      dob: {
        type: 'DATE',
        allowNull: true,
      },
      designation: type.STRING,
      departmentId: {
        type: type.INTEGER,
        allowNull: true,
      },
      allotment_order: type.STRING,
      allotted_date: {
        type: 'DATE',
        allowNull: true,
      },
      vacated_date: {
        type: 'DATE',
        allowNull: true,
      },
      vacant_remark: type.TEXT,
      is_current: {
        type: type.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      status: {
        type: type.STRING(10),
        allowNull: false,
        defaultValue: '1',
      },
    },
    {
      tableName: 'quarter_histories',
      indexes: [
        {
          name: 'idx_qh_unit_current',
          fields: ['quarterUnitId', 'is_current', 'status'],
        },
        {
          name: 'uniq_qh_source_record',
          unique: true,
          fields: ['source_type', 'source_record_id'],
        },
        {
          name: 'idx_qh_aadhaar_current',
          fields: ['aadhaar_number', 'is_current', 'status'],
        },
        {
          name: 'idx_qh_user',
          fields: ['userId'],
        },
      ],
    }
  );

  quarterHistory.associate = function (models) {
    quarterHistory.belongsTo(models.quarterUnit, { foreignKey: 'quarterUnitId', constraints: false });
    quarterHistory.belongsTo(models.users, { foreignKey: 'userId', constraints: false });
    quarterHistory.belongsTo(models.department, { foreignKey: 'departmentId', constraints: false });
  };

  return quarterHistory;
};
