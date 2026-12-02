const { handleRegisterRequest } = require("../lib/register");

/**
 * Vercel Serverless Function entrypoint for POST /api/register.
 * Vercel automatically maps files inside the /api directory to /api/<filename>,
 * whereas server.js is only used when running locally via `npm start`.
 */
module.exports = async (req, res) => {
  return handleRegisterRequest(req, res);
};
