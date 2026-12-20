const jwt = require('jsonwebtoken');





/**
 * Signs a short-lived JWT carrying the user's id.
 * @param {import('mongoose').Types.ObjectId|string} userId - Account to encode.
 * @returns {string} Signed JWT, valid for 7 days (or JWT_EXPIRES_IN).
 */
function signToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}




/**
 * Pulls the raw JWT from the `Authorization: Bearer <token>` header.
 * @param {import('express').Request} req
 * @returns {string|null} Token without the "Bearer " prefix, or null when absent.
 */
function extractToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
}





/**
 * Route guard that rejects requests without a valid JWT (401).
 * On success it attaches the decoded payload (e.g. `{ id }`) to `req.user`.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function protect(req, res, next) {
  const token = extractToken(req);

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized — please log in to continue',
    });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch (_err) {
    return res.status(401).json({
      success: false,
      message: 'Session expired or invalid — please log in again',
    });
  }
}






/**
 * Attaches `req.user` when a valid token is present, but never blocks the
 * request — used by public endpoints (feed) that personalize for logged-in users.
 * @param {import('express').Request} req
 * @param {import('express').Response} _res
 * @param {import('express').NextFunction} next
 */
function optionalAuth(req, _res, next) {
  const token = extractToken(req);
  if (token) {
    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET);
    } catch (_err) {
      req.user = null;
    }
  }
  return next();
}

module.exports = { signToken, protect, optionalAuth };
