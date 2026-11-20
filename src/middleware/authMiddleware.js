const jwt = require('jsonwebtoken')
const User = require('../models/User')
const BlacklistedToken = require('../models/BlacklistedToken')

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Not authorized' })
    }

    const token = authHeader.slice('Bearer '.length).trim()
    if (!token) {
      return res.status(401).json({ success: false, message: 'Not authorized' })
    }

    // check if this token was logged out earlier
    const isBlacklisted = await BlacklistedToken.findOne({ token })
    if (isBlacklisted) {
      return res.status(401).json({ success: false, message: 'Token is no longer valid, please login again' })
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET)

    if (decoded?.type !== 'access') {
      return res.status(401).json({ success: false, message: 'Token is invalid or expired' })
    }

    req.user = await User.findById(decoded.id).select('+tokenVersion -password -resetPasswordToken -resetPasswordExpire')

    if (!req.user) {
      return res.status(401).json({ success: false, message: 'User not found' })
    }

    if (decoded.tokenVersion !== req.user.tokenVersion) {
      return res.status(401).json({ success: false, message: 'Token is invalid or expired' })
    }

    req.token = token

    next()
  } catch (error) {
    res.status(401).json({ success: false, message: 'Token is invalid or expired' })
  }
}

// only let admins through - viewers get blocked from editing stuff
const requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Admin access required' })
  }
  next()
}

module.exports = { protect, requireAdmin }
