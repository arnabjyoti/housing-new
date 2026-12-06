'use strict';

module.exports = (sequelize, type) => {
  const activityLog = sequelize.define(
    'activityLog',
    {
      id: {
        type: type.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      actorId: {
        type: type.INTEGER,
        allowNull: true
      },
      actorName: {
        type: type.STRING,
        allowNull: true
      },
      actorRole: {
        type: type.STRING,
        allowNull: true
      },
      actorEmail: {
        type: type.STRING,
        allowNull: true
      },
      module: {
        type: type.STRING,
        allowNull: false
      },
      action: {
        type: type.STRING,
        allowNull: false
      },
      source: {
        type: type.STRING,
        allowNull: false,
        defaultValue: 'Auto'
      },
      method: {
        type: type.STRING(16),
        allowNull: true
      },
      endpoint: {
        type: type.STRING,
        allowNull: true
      },
      targetId: {
        type: type.STRING,
        allowNull: true
      },
      description: {
        type: type.TEXT,
        allowNull: false
      },
      metadata: {
        type: type.TEXT,
        allowNull: true
      },
      status: {
        type: type.STRING,
        allowNull: false,
        defaultValue: 'Logged'
      },
      outcome: {
        type: type.STRING,
        allowNull: false,
        defaultValue: 'Success'
      },
      httpStatus: {
        type: type.INTEGER,
        allowNull: true
      },
      ipAddress: {
        type: type.STRING(64),
        allowNull: true
      },
      reviewNote: {
        type: type.TEXT,
        allowNull: true
      },
      reviewedById: {
        type: type.INTEGER,
        allowNull: true
      },
      reviewedByName: {
        type: type.STRING,
        allowNull: true
      },
      reviewedAt: {
        type: type.DATE,
        allowNull: true
      }
    },
    {}
  );

  activityLog.associate = function (models) {
    activityLog.belongsTo(models.users, { as: 'actor', foreignKey: 'actorId' });
    activityLog.belongsTo(models.users, { as: 'reviewer', foreignKey: 'reviewedById' });
  };

  return activityLog;
};
