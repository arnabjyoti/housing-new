'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const columns = await queryInterface.describeTable('quarters');
    if (!columns.aadhaar_doc) {
      await queryInterface.addColumn('quarters', 'aadhaar_doc', {
        type: Sequelize.STRING,
        allowNull: true,
        defaultValue: null
      });
    }
  },

  down: async (queryInterface) => {
    const columns = await queryInterface.describeTable('quarters');
    if (columns.aadhaar_doc) {
      await queryInterface.removeColumn('quarters', 'aadhaar_doc');
    }
  }
};
