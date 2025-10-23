const _                  = require('lodash');
const error              = require('../lib/error');
const utils              = require('../lib/utils');
const apiKeyModel        = require('../models/api_key');
const internalAuditLog   = require('./audit-log');
const crypto             = require('crypto');

function omissions () {
	return ['is_deleted', 'secret'];
}

/**
 * Generate a secure random API key
 * @returns {String}
 */
function generateApiKey() {
	// Generate a 32-byte random key and encode it as base64
	// Format: npm_<32 random characters>
	return 'npm_' + crypto.randomBytes(32).toString('base64').replace(/[+/=]/g, '').substring(0, 40);
}

const internalApiKey = {

	/**
	 * @param   {Access}  access
	 * @param   {Object}  data
	 * @param   {Integer} data.user_id
	 * @param   {String}  data.name
	 * @param   {String}  [data.expires_on]
	 * @returns {Promise}
	 */
	create: (access, data) => {
		// Only allow users to create API keys for themselves, or admins can create for others
		let target_user_id = data.user_id || access.token.getUserId(0);

		return access.can('users:apikeys:create', target_user_id)
			.then(() => {
				// Generate the plain API key
				const plainKey = generateApiKey();

				// Create the API key record with hashed secret
				return apiKeyModel
					.query()
					.insertAndFetch({
						user_id: target_user_id,
						name: data.name,
						secret: plainKey, // Will be hashed in $beforeInsert
						expires_on: data.expires_on || null,
						meta: {}
					})
					.then((apiKey) => {
						// Return the API key with the plain key (only time we can show it)
						return {
							..._.omit(apiKey, ['secret']),
							key: plainKey // Return plain key only on creation
						};
					});
			})
			.then((apiKey) => {
				// Add to audit log
				return internalAuditLog.add(access, {
					action:      'created',
					object_type: 'api-key',
					object_id:   apiKey.id,
					meta:        _.omit(apiKey, ['key']) // Don't log the plain key
				})
					.then(() => {
						return apiKey;
					});
			});
	},

	/**
	 * @param  {Access}  access
	 * @param  {Object}  data
	 * @param  {Integer} data.id
	 * @param  {Integer} data.user_id
	 * @return {Promise}
	 */
	get: (access, data) => {
		return access.can('users:apikeys:get', data.user_id)
			.then(() => {
				return apiKeyModel
					.query()
					.where('is_deleted', 0)
					.andWhere('id', data.id)
					.andWhere('user_id', data.user_id)
					.first()
					.then(utils.omitRow(omissions()));
			})
			.then((row) => {
				if (!row || !row.id) {
					throw new error.ItemNotFoundError(data.id);
				}
				return row;
			});
	},

	/**
	 * Get all API keys for a user
	 *
	 * @param   {Access}  access
	 * @param   {Integer} user_id
	 * @returns {Promise}
	 */
	getAll: (access, user_id) => {
		return access.can('users:apikeys:list', user_id)
			.then(() => {
				return apiKeyModel
					.query()
					.where('is_deleted', 0)
					.andWhere('user_id', user_id)
					.orderBy('created_on', 'DESC')
					.then(utils.omitRows(omissions()));
			});
	},

	/**
	 * @param {Access}  access
	 * @param {Object}  data
	 * @param {Integer} data.id
	 * @param {Integer} data.user_id
	 * @returns {Promise}
	 */
	delete: (access, data) => {
		return access.can('users:apikeys:delete', data.user_id)
			.then(() => {
				return internalApiKey.get(access, data);
			})
			.then((apiKey) => {
				if (!apiKey) {
					throw new error.ItemNotFoundError(data.id);
				}

				return apiKeyModel
					.query()
					.where('id', apiKey.id)
					.patch({
						is_deleted: 1
					})
					.then(() => {
						// Add to audit log
						return internalAuditLog.add(access, {
							action:      'deleted',
							object_type: 'api-key',
							object_id:   apiKey.id,
							meta:        _.omit(apiKey, omissions())
						});
					});
			})
			.then(() => {
				return true;
			});
	},

	/**
	 * Verify an API key and return the associated user
	 * This also updates the last_used_on timestamp and auto-renews if needed
	 *
	 * @param   {String}  key - The plain API key
	 * @returns {Promise}
	 */
	verifyKey: (key) => {
		if (!key || !key.startsWith('npm_')) {
			return Promise.reject(new error.AuthError('Invalid API key format'));
		}

		// Find all non-deleted API keys and check each one
		return apiKeyModel
			.query()
			.where('is_deleted', 0)
			.then((apiKeys) => {
				// Check each key until we find a match
				const verifyPromises = apiKeys.map((apiKey) => {
					return apiKey.verifyKey(key)
						.then((isValid) => {
							if (isValid) {
								return apiKey;
							}
							return null;
						})
						.catch(() => null);
				});

				return Promise.all(verifyPromises)
					.then((results) => {
						// Find the first valid key
						const validKey = results.find(k => k !== null);
						if (!validKey) {
							throw new error.AuthError('Invalid API key');
						}
						return validKey;
					});
			})
			.then((apiKey) => {
				// Check if expired
				if (apiKey.expires_on && new Date(apiKey.expires_on) < new Date()) {
					throw new error.AuthError('API key has expired');
				}

				// Update last_used_on and auto-renew if within 30 days of expiration
				const now = new Date();
				const updates = {
					last_used_on: now
				};

				if (apiKey.expires_on) {
					const expiresOn = new Date(apiKey.expires_on);
					const daysUntilExpiration = (expiresOn - now) / (1000 * 60 * 60 * 24);

					// Auto-renew if within 30 days of expiration
					if (daysUntilExpiration < 30) {
						const newExpiration = new Date();
						newExpiration.setFullYear(newExpiration.getFullYear() + 1);
						updates.expires_on = newExpiration;
					}
				}

				return apiKeyModel
					.query()
					.patchAndFetchById(apiKey.id, updates)
					.withGraphFetched('user')
					.then((updatedKey) => {
						return updatedKey.user;
					});
			});
	}
};

module.exports = internalApiKey;
