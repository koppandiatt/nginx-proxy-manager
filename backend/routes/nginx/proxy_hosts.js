const express           = require('express');
const validator         = require('../../lib/validator');
const jwtdecode         = require('../../lib/express/jwt-decode');
const apiValidator      = require('../../lib/validator/api');
const internalProxyHost = require('../../internal/proxy-host');
const schema            = require('../../schema');

let router = express.Router({
	caseSensitive: true,
	strict:        true,
	mergeParams:   true
});

/**
 * /api/nginx/proxy-hosts
 */
router
	.route('/')
	.options((req, res) => {
		res.sendStatus(204);
	})
	.all(jwtdecode())

	/**
	 * GET /api/nginx/proxy-hosts
	 *
	 * Retrieve all proxy-hosts
	 */
	.get((req, res, next) => {
		validator({
			additionalProperties: false,
			properties:           {
				expand: {
					$ref: 'common#/properties/expand'
				},
				query: {
					$ref: 'common#/properties/query'
				}
			}
		}, {
			expand: (typeof req.query.expand === 'string' ? req.query.expand.split(',') : null),
			query:  (typeof req.query.query === 'string' ? req.query.query : null)
		})
			.then((data) => {
				return internalProxyHost.getAll(res.locals.access, data.expand, data.query);
			})
			.then((rows) => {
				res.status(200)
					.send(rows);
			})
			.catch(next);
	})

	/**
	 * POST /api/nginx/proxy-hosts
	 *
	 * Create a new proxy-host
	 */
	.post((req, res, next) => {
		apiValidator(schema.getValidationSchema('/nginx/proxy-hosts', 'post'), req.body)
			.then((payload) => {
				return internalProxyHost.create(res.locals.access, payload);
			})
			.then((result) => {
				res.status(201)
					.send(result);
			})
			.catch(next);
	});

/**
 * Delete proxy host by domain
 *
 * /api/nginx/proxy-hosts/delete
 */
router
	.route('/delete')
	.options((_, res) => {
		res.sendStatus(204);
	})
	.all(jwtdecode())

	/**
	 * DELETE /api/nginx/proxy-hosts/delete
	 *
	 * Delete a proxy host by domain name
	 */
	.delete((req, res, next) => {
		validator({
			required:             ['domain'],
			additionalProperties: false,
			properties:           {
				domain: {
					type:      'string',
					minLength: 1
				}
			}
		}, req.body)
			.then((data) => {
				return internalProxyHost.deleteByDomain(res.locals.access, data.domain);
			})
			.then((result) => {
				res.status(200).send(result);
			})
			.catch(next);
	});

/**
 * Specific proxy-host
 *
 * /api/nginx/proxy-hosts/123
 */
router
	.route('/:host_id')
	.options((req, res) => {
		res.sendStatus(204);
	})
	.all(jwtdecode())

	/**
	 * GET /api/nginx/proxy-hosts/123
	 *
	 * Retrieve a specific proxy-host
	 */
	.get((req, res, next) => {
		validator({
			required:             ['host_id'],
			additionalProperties: false,
			properties:           {
				host_id: {
					$ref: 'common#/properties/id'
				},
				expand: {
					$ref: 'common#/properties/expand'
				}
			}
		}, {
			host_id: req.params.host_id,
			expand:  (typeof req.query.expand === 'string' ? req.query.expand.split(',') : null)
		})
			.then((data) => {
				return internalProxyHost.get(res.locals.access, {
					id:     parseInt(data.host_id, 10),
					expand: data.expand
				});
			})
			.then((row) => {
				res.status(200)
					.send(row);
			})
			.catch(next);
	})

	/**
	 * PUT /api/nginx/proxy-hosts/123
	 *
	 * Update and existing proxy-host
	 */
	.put((req, res, next) => {
		apiValidator(schema.getValidationSchema('/nginx/proxy-hosts/{hostID}', 'put'), req.body)
			.then((payload) => {
				payload.id = parseInt(req.params.host_id, 10);
				return internalProxyHost.update(res.locals.access, payload);
			})
			.then((result) => {
				res.status(200)
					.send(result);
			})
			.catch(next);
	})

	/**
	 * DELETE /api/nginx/proxy-hosts/123
	 *
	 * Update and existing proxy-host
	 */
	.delete((req, res, next) => {
		internalProxyHost.delete(res.locals.access, {id: parseInt(req.params.host_id, 10)})
			.then((result) => {
				res.status(200)
					.send(result);
			})
			.catch(next);
	});

/**
 * Enable proxy-host
 *
 * /api/nginx/proxy-hosts/123/enable
 */
router
	.route('/:host_id/enable')
	.options((_, res) => {
		res.sendStatus(204);
	})
	.all(jwtdecode())

	/**
	 * POST /api/nginx/proxy-hosts/123/enable
	 */
	.post((req, res, next) => {
		internalProxyHost.enable(res.locals.access, {id: parseInt(req.params.host_id, 10)})
			.then((result) => {
				res.status(200)
					.send(result);
			})
			.catch(next);
	});

/**
 * Disable proxy-host
 *
 * /api/nginx/proxy-hosts/123/disable
 */
router
	.route('/:host_id/disable')
	.options((_, res) => {
		res.sendStatus(204);
	})
	.all(jwtdecode())

	/**
	 * POST /api/nginx/proxy-hosts/123/disable
	 */
	.post((req, res, next) => {
		internalProxyHost.disable(res.locals.access, {id: parseInt(req.params.host_id, 10)})
			.then((result) => {
				res.status(200)
					.send(result);
			})
			.catch(next);
	});

/**
 * Check if proxy host exists by domain
 *
 * /api/nginx/proxy-hosts/check/:domain
 */
router
	.route('/check/:domain')
	.options((_, res) => {
		res.sendStatus(204);
	})
	.all(jwtdecode())

	/**
	 * GET /api/nginx/proxy-hosts/check/example.com
	 *
	 * Check if a proxy host exists for a given domain
	 */
	.get((req, res, next) => {
		validator({
			required:             ['domain'],
			additionalProperties: false,
			properties:           {
				domain: {
					type: 'string',
					minLength: 1
				}
			}
		}, {
			domain: req.params.domain
		})
			.then((data) => {
				return internalProxyHost.getByDomain(res.locals.access, data.domain);
			})
			.then((host) => {
				if (host) {
					res.status(200).send({
						exists: true,
						host: host
					});
				} else {
					res.status(200).send({
						exists: false,
						host: null
					});
				}
			})
			.catch(next);
	});

/**
 * Upsert proxy host
 *
 * /api/nginx/proxy-hosts/upsert
 */
router
	.route('/upsert')
	.options((_, res) => {
		res.sendStatus(204);
	})
	.all(jwtdecode())

	/**
	 * POST /api/nginx/proxy-hosts/upsert
	 *
	 * Create a proxy host or return existing one if domain already exists
	 */
	.post((req, res, next) => {
		apiValidator(schema.getValidationSchema('/nginx/proxy-hosts', 'post'), req.body)
			.then((payload) => {
				return internalProxyHost.upsert(res.locals.access, payload);
			})
			.then((result) => {
				if (result.existing) {
					// Return existing host with 200 status
					res.status(200).send(result.host);
				} else {
					// Return newly created host with 201 status
					res.status(201).send(result.host);
				}
			})
			.catch(next);
	});

module.exports = router;
