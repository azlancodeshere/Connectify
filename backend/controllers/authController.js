const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { signToken } = require('../middleware/auth');

const AVATAR_PALETTE = [
  '#2563eb', 
  '#4f46e5', 
  '#0891b2', 
  '#059669', 
  '#7c3aed', 
  '#e11d48', 
  '#ea580c', 
];





 // Picks a deterministic avatar color from the username, so the same user
 //always gets the same color across sessions and devices.
 
 
function avatarColorFor(username) {
  let hash = 0;
  for (let i = 0; i < username.length; i += 1) {
    hash = (hash * 31 + username.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

// Basic email format check (non-whitespace local@domain.tld). 
const emailOk = (value) => /^\S+@\S+\.\S+$/.test(String(value || '').trim());

/// Escapes regex metacharacters so user input can be safely embedded in a RegExp. 
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');







 // Validates credentials, ensures email/username uniqueness, hashes the
 // password with bcrypt, creates the user, and returns a signed JWT.
 
async function signup(req, res) {
  try {
    const { username, email, password } = req.body || {};
    const name = String(username || '').trim();
    const mail = String(email || '').trim().toLowerCase();
    const pwd = String(password || '');

    if (name.length < 3 || name.length > 30) {
      return res.status(400).json({
        success: false,
        message: 'Username must be between 3 and 30 characters',
      });
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
      return res.status(400).json({
        success: false,
        message: 'Username can only contain letters, numbers, dots, underscores, or hyphens',
      });
    }
    if (!emailOk(mail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address',
      });
    }
    if (pwd.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters',
      });
    }

    const existing = await User.findOne({
      $or: [
        { email: mail },
        { username: new RegExp(`^${escapeRegex(name)}$`, 'i') },
      ],
    });
    if (existing) {
      const message =
        existing.email === mail
          ? 'An account with this email already exists'
          : 'This username is already taken';
      return res.status(409).json({ success: false, message });
    }

    const hashedPassword = await bcrypt.hash(pwd, 10);
    const user = await User.create({
      username: name,
      email: mail,
      password: hashedPassword,
      avatarColor: avatarColorFor(name),
    });

    return res.status(201).json({
      success: true,
      message: 'Account created successfully',
      data: { token: signToken(user._id), user },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Email or username is already in use',
      });
    }
    if (err.name === 'ValidationError') {
      const firstMsg = Object.values(err.errors)[0]?.message || 'Invalid input';
      return res.status(400).json({ success: false, message: firstMsg });
    }
    console.error('signup error:', err.message);
    return res.status(500).json({ success: false, message: 'Server error during signup' });
  }
}





/**
 * POST /api/auth/login
 * Verifies email + password against the stored bcrypt hash and returns a JWT.
 */
async function login(req, res) {
  try {
    const { email, password } = req.body || {};
    const mail = String(email || '').trim().toLowerCase();
    const pwd = String(password || '');

    if (!mail || !pwd) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    const user = await User.findOne({ email: mail }).select('+password');
    if (!user || !(await bcrypt.compare(pwd, user.password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    return res.json({
      success: true,
      message: 'Logged in successfully',
      data: { token: signToken(user._id), user },
    });
  } catch (err) {
    console.error('login error:', err.message);
    return res.status(500).json({ success: false, message: 'Server error during login' });
  }
}





/**
 * GET /api/auth/me (protected)
 * Returns the authenticated user's profile for session hydration on the client.
 */
async function getMe(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    return res.json({ success: true, data: { user } });
  } catch (err) {
    console.error('getMe error:', err.message);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

module.exports = { signup, login, getMe };
