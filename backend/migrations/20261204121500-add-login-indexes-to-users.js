'use strict';

module.exports = {
  up: async (queryInterface) => {
    const indexes = await queryInterface.showIndex('users');
    const existingNames = new Set(indexes.map((idx) => idx.name));

    if (!existingNames.has('idx_users_email')) {
      await queryInterface.addIndex('users', ['email'], {
        name: 'idx_users_email'
      });
    }

    if (!existingNames.has('idx_users_phone_no')) {
      await queryInterface.addIndex('users', ['phone_no'], {
        name: 'idx_users_phone_no'
      });
    }
  },

  down: async (queryInterface) => {
    const indexes = await queryInterface.showIndex('users');
    const existingNames = new Set(indexes.map((idx) => idx.name));

    if (existingNames.has('idx_users_email')) {
      await queryInterface.removeIndex('users', 'idx_users_email');
    }

    if (existingNames.has('idx_users_phone_no')) {
      await queryInterface.removeIndex('users', 'idx_users_phone_no');
    }
  }
};
