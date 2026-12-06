'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const columns = await queryInterface.describeTable('users');
    if (!columns.dob) {
      await queryInterface.addColumn('users', 'dob', {
        type: Sequelize.DATEONLY,
        allowNull: true,
        defaultValue: null
      });
    }
  },

  down: async (queryInterface) => {
    const columns = await queryInterface.describeTable('users');
    if (columns.dob) {
      await queryInterface.removeColumn('users', 'dob');
    }
  }
};
