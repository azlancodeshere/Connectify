const express = require('express');
const { signup, login, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Public auth endpoints — no token required.
router.post('/signup', signup);
router.post('/login', login);

// Returns the current authenticated user's profile (JWT required).
router.get('/me', protect, getMe);

module.exports = router;
