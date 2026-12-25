'use strict';

module.exports = (sequelize, type) => {
  const quarterUnit = sequelize.define(
    'quarterUnit',
    {
      id: {
        type: type.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      qrtr_no: {
        type: type.STRING,
        allowNull: false,
      },
      qrtr_type: {
        type: type.STRING,
        allowNull: false,
      },
      normalized_qrtr_no: {
        type: type.STRING,
        allowNull: false,
      },
      normalized_type: {
        type: type.STRING,
        allowNull: false,
      },
      qrtr_longitude: type.STRING,
      qrtr_letitude: type.STRING,
      gMapLink: type.STRING,
      photo_1: type.STRING,
      photo_2: type.STRING,
      photo_3: type.STRING,
      photo_4: type.STRING,
      photo_5: type.STRING,
      photo_6: type.STRING,
      photo_7: type.STRING,
      photo_8: type.STRING,
      occupancy_status: {
        type: type.STRING(20),
        allowNull: false,
        defaultValue: 'Occupied',
      },
      current_history_id: {
        type: type.INTEGER,
        allowNull: true,
      },
      status: {
        type: type.STRING(10),
        allowNull: false,
        defaultValue: '1',
      },
    },
    {
      tableName: 'quarter_units',
      indexes: [
        {
          name: 'uniq_quarter_units_identity',
          unique: true,
          fields: ['locationId', 'sectorId', 'normalized_type', 'normalized_qrtr_no'],
        },
        {
          name: 'idx_quarter_units_occupancy',
          fields: ['status', 'occupancy_status'],
        },
        {
          name: 'idx_quarter_units_current_history',
          fields: ['current_history_id'],
        },
      ],
    }
  );

  quarterUnit.associate = function (models) {
    quarterUnit.belongsTo(models.location);
    quarterUnit.belongsTo(models.sector);
    quarterUnit.hasMany(models.quarterHistory, { foreignKey: 'quarterUnitId' });
    quarterUnit.belongsTo(models.quarterHistory, {
      as: 'currentHistory',
      foreignKey: 'current_history_id',
      constraints: false,
    });
    quarterUnit.hasMany(models.application, { foreignKey: 'quarterUnitId' });
    quarterUnit.hasMany(models.quarterAllotment, { foreignKey: 'quarterUnitId' });
  };

  return quarterUnit;
};
