const Access = require('../access');
const internalApiKey = require('../../internal/api-key');
const internalToken = require('../../internal/token');

module.exports = () => {
	return function (req, res, next) {
		res.locals.access = null;

		// Check if API Key is provided
		if (res.locals.api_key) {
			// Verify API key and get user, then generate a token for that user
			internalApiKey.verifyKey(res.locals.api_key)
				.then((user) => {
					// Generate a token for this user
					return internalToken.getTokenFromUser(user);
				})
				.then((token_data) => {
					// Create access with the generated token
					let access = new Access(token_data.token);
					return access.load()
						.then(() => {
							res.locals.access = access;
							next();
						});
				})
				.catch(next);
		} else {
			// Normal JWT token flow
			let access = new Access(res.locals.token || null);
			access.load()
				.then(() => {
					res.locals.access = access;
					next();
				})
				.catch(next);
		}
	};
};

