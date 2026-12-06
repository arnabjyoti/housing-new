'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('quarters', 'aadhaar_number', {
      type: Sequelize.STRING(20),
      allowNull: true,
      defaultValue: null
    });

    await queryInterface.addIndex('quarters', ['aadhaar_number'], {
      name: 'idx_quarters_aadhaar_number'
    });
  },

  down: async (queryInterface) => {
    await queryInterface.removeIndex('quarters', 'idx_quarters_aadhaar_number');
    await queryInterface.removeColumn('quarters', 'aadhaar_number');
  }
};
