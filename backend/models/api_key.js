// Objection Docs:
// http://vincit.github.io/objection.js/

const bcrypt  = require('bcrypt');
const db      = require('../db');
const helpers = require('../lib/helpers');
const Model   = require('objection').Model;
const User    = require('./user');
const now     = require('./now_helper');

Model.knex(db);

const boolFields = [
	'is_deleted',
];

function encryptSecret () {
	/* jshint -W040 */
	let _this = this;

	if (_this.secret && !_this.secret.startsWith('$2')) {
		// Only hash if not already hashed (bcrypt hashes start with $2)
		return bcrypt.hash(_this.secret, 13)
			.then(function (hash) {
				_this.secret = hash;
			});
	}

	return null;
}

class ApiKey extends Model {
	$beforeInsert (queryContext) {
		this.created_on  = now();
		this.modified_on = now();

		// Default for meta
		if (typeof this.meta === 'undefined') {
			this.meta = {};
		}

		// Set default expiration to 1 year if not specified
		if (!this.expires_on) {
			const expirationDate = new Date();
			expirationDate.setFullYear(expirationDate.getFullYear() + 1);
			this.expires_on = expirationDate;
		}

		return encryptSecret.apply(this, queryContext);
	}

	$beforeUpdate (queryContext) {
		this.modified_on = now();
		return encryptSecret.apply(this, queryContext);
	}

	$parseDatabaseJson(json) {
		json = super.$parseDatabaseJson(json);
		return helpers.convertIntFieldsToBool(json, boolFields);
	}

	$formatDatabaseJson(json) {
		json = helpers.convertBoolFieldsToInt(json, boolFields);
		return super.$formatDatabaseJson(json);
	}

	/**
	 * Verify a plain API key against the encrypted secret
	 *
	 * @param {String} key
	 * @returns {Promise}
	 */
	verifyKey (key) {
		return bcrypt.compare(key, this.secret);
	}

	static get name () {
		return 'ApiKey';
	}

	static get tableName () {
		return 'api_key';
	}

	static get jsonAttributes () {
		return ['meta'];
	}

	static get relationMappings () {
		return {
			user: {
				relation:   Model.BelongsToOneRelation,
				modelClass: User,
				join:       {
					from: 'api_key.user_id',
					to:   'user.id'
				},
				filter: {
					is_deleted: 0
				}
			}
		};
	}
}

module.exports = ApiKey;
