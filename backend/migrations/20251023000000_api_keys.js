const migrate_name = 'api_keys';
const logger       = require('../logger').migrate;

/**
 * Migrate
 *
 * @see http://knexjs.org/#Schema
 *
 * @param   {Object} knex
 * @returns {Promise}
 */
exports.up = function (knex) {
	logger.info('[' + migrate_name + '] Migrating Up...');

	return knex.schema.createTable('api_key', (table) => {
		table.increments('id').primary().unsigned();
		table.dateTime('created_on').notNull();
		table.dateTime('modified_on').notNull();
		table.integer('user_id').notNull().unsigned();
		table.string('name', 100).notNull();
		table.string('secret').notNull(); // bcrypt hashed API key
		table.dateTime('expires_on').nullable();
		table.dateTime('last_used_on').nullable();
		table.integer('is_deleted').notNull().unsigned().defaultTo(0);
		table.json('meta').nullable();
	})
		.then(function () {
			logger.info('[' + migrate_name + '] api_key Table created');

			return knex.schema.table('api_key', (table) => {
				table.foreign('user_id').references('user.id').onDelete('CASCADE').onUpdate('CASCADE');
			});
		})
		.then(function () {
			logger.info('[' + migrate_name + '] api_key Foreign Keys created');
		});
};

/**
 * Undo Migrate
 *
 * @param   {Object} knex
 * @returns {Promise}
 */
exports.down = function (knex) {
	logger.info('[' + migrate_name + '] Migrating Down...');

	return knex.schema.dropTable('api_key')
		.then(function () {
			logger.info('[' + migrate_name + '] api_key Table dropped');
		});
};
