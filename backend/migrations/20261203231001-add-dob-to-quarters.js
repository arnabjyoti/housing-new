'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const columns = await queryInterface.describeTable('quarters');
    if (!columns.dob) {
      await queryInterface.addColumn('quarters', 'dob', {
        type: Sequelize.DATEONLY,
        allowNull: true,
        defaultValue: null
      });
    }
  },

  down: async (queryInterface) => {
    const columns = await queryInterface.describeTable('quarters');
    if (columns.dob) {
      await queryInterface.removeColumn('quarters', 'dob');
    }
  }
};
