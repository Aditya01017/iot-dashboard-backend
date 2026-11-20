const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const BlacklistedToken = require('../models/BlacklistedToken');
const { isEmailConfigured, sendPasswordResetEmail } = require('../emailService');

const GENERIC_RESET_MESSAGE = 'If an account exists for that email, reset instructions will be sent.';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const generateToken = (user) => jwt.sign(
  { id: String(user._id), type: 'access', tokenVersion: user.tokenVersion },
  process.env.JWT_SECRET,
  { expiresIn: process.env.JWT_EXPIRES_IN || '15m' },
);

const generateRefreshToken = (user) => jwt.sign(
  { id: String(user._id), type: 'refresh', tokenVersion: user.tokenVersion },
  process.env.JWT_SECRET,
  { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' },
);

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
});

const register = async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!name || name.length > 100 || !EMAIL_PATTERN.test(email) || password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Provide a valid name, email, and password of at least 8 characters.',
      });
    }

    const user = await User.create({ name, email, password, role: 'viewer' });
    const token = generateToken(user);
    const refreshToken = generateRefreshToken(user);

    return res.status(201).json({
      success: true,
      data: { token, refreshToken, user: publicUser(user) },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'Email already exists' });
    }
    console.error('Registration failed:', error.message);
    return res.status(500).json({ success: false, message: 'Unable to create account' });
  }
};

const login = async (req, res) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Missing credentials' });
    }

    const user = await User.findOne({ email }).select('+tokenVersion');
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const token = generateToken(user);
    const refreshToken = generateRefreshToken(user);
    return res.status(200).json({
      success: true,
      data: { token, refreshToken, user: publicUser(user) },
    });
  } catch (error) {
    console.error('Login failed:', error.message);
    return res.status(500).json({ success: false, message: 'Unable to sign in' });
  }
};

const forgotPassword = async (req, res) => {
  if (!isEmailConfigured()) {
    return res.status(503).json({
      success: false,
      message: 'Password recovery email is not configured on this server.',
    });
  }

  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!EMAIL_PATTERN.test(email)) {
    return res.status(200).json({ success: true, message: GENERIC_RESET_MESSAGE });
  }

  try {
    const user = await User.findOne({ email });
    if (user) {
      const resetToken = user.getResetPasswordToken();
      await user.save({ validateBeforeSave: false });

      const resetUrl = new URL(`/reset-password/${resetToken}`, process.env.FRONTEND_URL || 'http://localhost:5173');
      try {
        await sendPasswordResetEmail(user.email, resetUrl.toString());
      } catch (error) {
        user.resetPasswordToken = undefined;
        user.resetPasswordExpire = undefined;
        await user.save({ validateBeforeSave: false });
        console.error('Password reset email could not be sent:', error.message);
      }
    }

    return res.status(200).json({ success: true, message: GENERIC_RESET_MESSAGE });
  } catch (error) {
    console.error('Password reset request failed:', error.message);
    return res.status(200).json({ success: true, message: GENERIC_RESET_MESSAGE });
  }
};

const resetPassword = async (req, res) => {
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (password.length < 8) {
    return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
  }

  try {
    const resetPasswordToken = crypto.createHash('sha256').update(req.params.token).digest('hex');
    const user = await User.findOne({
      resetPasswordToken,
      resetPasswordExpire: { $gt: Date.now() },
    }).select('+tokenVersion');
    if (!user) return res.status(400).json({ success: false, message: 'Invalid or expired reset link.' });

    user.password = password;
    user.tokenVersion += 1;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();

    return res.status(200).json({ success: true, message: 'Password updated. Please sign in.' });
  } catch (error) {
    console.error('Password reset failed:', error.message);
    return res.status(500).json({ success: false, message: 'Unable to reset password.' });
  }
};

const logout = async (req, res) => {
  try {
    const tokens = [req.token, req.body?.refreshToken].filter(Boolean);
    for (const token of tokens) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.id !== String(req.user._id) || !Number.isFinite(decoded.exp)) continue;
        await BlacklistedToken.updateOne(
          { token },
          { $setOnInsert: { token, expiresAt: new Date(decoded.exp * 1000) } },
          { upsert: true },
        );
      } catch {
        // Ignore an invalid refresh token while still revoking the authenticated access token.
      }
    }
    return res.status(200).json({ success: true, message: 'Logged out' });
  } catch (error) {
    console.error('Logout failed:', error.message);
    return res.status(500).json({ success: false, message: 'Unable to log out' });
  }
};

const refresh = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken || await BlacklistedToken.exists({ token: refreshToken })) {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }

    const decoded = jwt.verify(refreshToken, process.env.JWT_SECRET);
    if (decoded.type !== 'refresh') {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }

    const user = await User.findById(decoded.id).select('+tokenVersion');
    if (!user || decoded.tokenVersion !== user.tokenVersion) {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }

    const token = generateToken(user);
    const newRefreshToken = generateRefreshToken(user);
    return res.status(200).json({
      success: true,
      data: { token, refreshToken: newRefreshToken, user: publicUser(user) },
    });
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
  }
};

const getMe = (req, res) => res.status(200).json({ success: true, data: publicUser(req.user) });

const updateMe = async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 100) {
    return res.status(400).json({ success: false, message: 'Name must be between 1 and 100 characters.' });
  }

  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { name } },
      { new: true, runValidators: true, select: '_id name email role' },
    );
    return res.status(200).json({ success: true, data: publicUser(user) });
  } catch (error) {
    console.error('Profile update failed:', error.message);
    return res.status(500).json({ success: false, message: 'Unable to update profile' });
  }
};

module.exports = { register, login, logout, refresh, forgotPassword, resetPassword, getMe, updateMe };
