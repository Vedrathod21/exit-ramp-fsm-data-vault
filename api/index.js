/**
 * Vercel Serverless Function Entry Point
 * Routes /api/* and /branding/* requests to EXITRAMP FSM Data Vault server handler.
 */
const requestListener = require('../server');

module.exports = async (req, res) => {
  return requestListener(req, res);
};
