'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const columns = await queryInterface.describeTable('users');
    if (!columns.aadhaar_number) {
      await queryInterface.addColumn('users', 'aadhaar_number', {
        type: Sequelize.STRING(20),
        allowNull: true,
        defaultValue: null
      });
    }

    const indexes = await queryInterface.showIndex('users');
    const hasAadhaarIndex = indexes.some(
      (idx) => idx.name === 'unique_users_aadhaar_number'
    );
    if (!hasAadhaarIndex) {
      await queryInterface.addIndex('users', ['aadhaar_number'], {
        unique: true,
        name: 'unique_users_aadhaar_number'
      });
    }
  },

  down: async (queryInterface) => {
    const indexes = await queryInterface.showIndex('users');
    if (indexes.some((idx) => idx.name === 'unique_users_aadhaar_number')) {
      await queryInterface.removeIndex('users', 'unique_users_aadhaar_number');
    }

    const columns = await queryInterface.describeTable('users');
    if (columns.aadhaar_number) {
      await queryInterface.removeColumn('users', 'aadhaar_number');
    }
  }
};
