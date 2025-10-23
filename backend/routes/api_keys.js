const express       = require('express');
const validator     = require('../lib/validator');
const jwtdecode     = require('../lib/express/jwt-decode');
const userIdFromMe  = require('../lib/express/user-id-from-me');
const internalApiKey = require('../internal/api-key');

let router = express.Router({
	caseSensitive: true,
	strict:        true,
	mergeParams:   true
});

/**
 * /api/users/:user_id/api-keys
 */
router
	.route('/')
	.options((_, res) => {
		res.sendStatus(204);
	})
	.all(jwtdecode())
	.all(userIdFromMe)

	/**
	 * GET /api/users/:user_id/api-keys
	 *
	 * Retrieve all API keys for a user
	 */
	.get((req, res, next) => {
		validator({
			required:             ['user_id'],
			additionalProperties: false,
			properties:           {
				user_id: {
					type: 'integer',
					minimum: 1
				}
			}
		}, {
			user_id: parseInt(req.params.user_id, 10)
		})
			.then((data) => {
				return internalApiKey.getAll(res.locals.access, data.user_id);
			})
			.then((apiKeys) => {
				res.status(200)
					.send(apiKeys);
			})
			.catch(next);
	})

	/**
	 * POST /api/users/:user_id/api-keys
	 *
	 * Create a new API key for a user
	 */
	.post((req, res, next) => {
		validator({
			required:             ['user_id', 'name'],
			additionalProperties: false,
			properties:           {
				user_id: {
					type: 'integer',
					minimum: 1
				},
				name: {
					type: 'string',
					minLength: 1,
					maxLength: 100
				},
				expires_on: {
					type: 'string',
					format: 'date-time'
				}
			}
		}, {
			user_id: parseInt(req.params.user_id, 10),
			name: req.body.name,
			expires_on: req.body.expires_on
		})
			.then((data) => {
				return internalApiKey.create(res.locals.access, data);
			})
			.then((result) => {
				res.status(201)
					.send(result);
			})
			.catch(next);
	});

/**
 * /api/users/:user_id/api-keys/:key_id
 */
router
	.route('/:key_id')
	.options((_, res) => {
		res.sendStatus(204);
	})
	.all(jwtdecode())
	.all(userIdFromMe)

	/**
	 * GET /api/users/:user_id/api-keys/:key_id
	 *
	 * Retrieve a specific API key
	 */
	.get((req, res, next) => {
		validator({
			required:             ['user_id', 'key_id'],
			additionalProperties: false,
			properties:           {
				user_id: {
					type: 'integer',
					minimum: 1
				},
				key_id: {
					type: 'integer',
					minimum: 1
				}
			}
		}, {
			user_id: parseInt(req.params.user_id, 10),
			id: parseInt(req.params.key_id, 10)
		})
			.then((data) => {
				return internalApiKey.get(res.locals.access, data);
			})
			.then((apiKey) => {
				res.status(200)
					.send(apiKey);
			})
			.catch(next);
	})

	/**
	 * DELETE /api/users/:user_id/api-keys/:key_id
	 *
	 * Revoke an API key
	 */
	.delete((req, res, next) => {
		validator({
			required:             ['user_id', 'key_id'],
			additionalProperties: false,
			properties:           {
				user_id: {
					type: 'integer',
					minimum: 1
				},
				key_id: {
					type: 'integer',
					minimum: 1
				}
			}
		}, {
			user_id: parseInt(req.params.user_id, 10),
			id: parseInt(req.params.key_id, 10)
		})
			.then((data) => {
				return internalApiKey.delete(res.locals.access, data);
			})
			.then((result) => {
				res.status(200)
					.send({
						result: result
					});
			})
			.catch(next);
	});

module.exports = router;
