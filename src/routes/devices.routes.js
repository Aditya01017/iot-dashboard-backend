const express = require('express');
const router = express.Router();
const { protect, requireAdmin } = require('../middleware/authMiddleware');
const {
  getDevices,
  getDevice,
  getDevicesSummary,
  createDevice,
  updateDevice,
  deleteDevice,
  updateDeviceStatus
} = require('../controllers/devices.controller');

// viewers can read, only admins can add/edit/delete
router.route('/')
  .get(protect, getDevices)
  .post(protect, requireAdmin, createDevice);

router.route('/summary')
  .get(protect, getDevicesSummary);

router.route('/:id')
  .get(protect, getDevice)
  .put(protect, requireAdmin, updateDevice)
  .delete(protect, requireAdmin, deleteDevice);

router.route('/:id/status')
  .patch(protect, requireAdmin, updateDeviceStatus);

module.exports = router;
