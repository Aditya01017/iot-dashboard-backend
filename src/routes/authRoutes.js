const express = require('express')
const rateLimit = require('express-rate-limit')
const router = express.Router()

const { register, login, logout, refresh, forgotPassword, resetPassword, getMe, updateMe } = require('../controllers/authController')
const { protect } = require('../middleware/authMiddleware')

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Please try again later.' },
})
const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many reset attempts. Please try again later.' },
})

router.post('/register', authLimiter, register)
router.post('/login', authLimiter, login)
router.post('/logout', protect, logout)
router.post('/refresh', authLimiter, refresh)
router.post('/forgot-password', resetLimiter, forgotPassword)
router.put('/reset-password/:token', resetLimiter, resetPassword)

router.get('/me', protect, getMe)
router.put('/me', protect, updateMe)

module.exports = router
