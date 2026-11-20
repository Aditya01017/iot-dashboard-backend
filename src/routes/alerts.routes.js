const express = require('express');
const router = express.Router();
const { protect, requireAdmin } = require('../middleware/authMiddleware');
const {
  getAlerts,
  acknowledgeAlert,
  deleteAlert,
  getRules,
  createRule,
  updateRule,
  toggleRule,
  deleteRule
} = require('../controllers/alerts.controller');

// viewers can read rules + alerts, only admins can change them
router.get('/rules', protect, getRules);
router.post('/rules', protect, requireAdmin, createRule);
router.put('/rules/:id', protect, requireAdmin, updateRule);
router.patch('/rules/:id/toggle', protect, requireAdmin, toggleRule);
router.delete('/rules/:id', protect, requireAdmin, deleteRule);

router.get('/', protect, getAlerts);
router.patch('/:id/acknowledge', protect, requireAdmin, acknowledgeAlert);
router.delete('/:id', protect, requireAdmin, deleteAlert);

module.exports = router;
