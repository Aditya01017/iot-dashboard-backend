const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getLatest,
  getHistory,
  getTypes,
  getAggregate,
  exportData
} = require('../controllers/sensors.controller');

router.get('/aggregate', protect, getAggregate);
router.get('/export', protect, exportData);

router.get('/:deviceId/latest', protect, getLatest);
router.get('/:deviceId/history', protect, getHistory);
router.get('/:deviceId/types', protect, getTypes);

module.exports = router;
