const mongoose = require('mongoose');
const { SENSOR_TYPES } = require('../config/sensors');

const alertRuleSchema = new mongoose.Schema({
  deviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Device',
    required: true
  },
  sensorType: {
    type: String,
    enum: SENSOR_TYPES,
    required: true
  },
  condition: {
    type: String,
    enum: ['gt', 'lt', 'gte', 'lte', 'eq'],
    required: true
  },
  threshold: {
    type: Number,
    required: true
  },
  severity: {
    type: String,
    enum: ['info', 'warning', 'critical'],
    default: 'warning'
  },
  active: {
    type: Boolean,
    default: true
  },
  notifyEmail: {
    type: String
  }
}, { timestamps: true });

// The alert engine runs this exact lookup for every incoming sensor reading.
alertRuleSchema.index({ deviceId: 1, sensorType: 1, active: 1 });

module.exports = mongoose.model('AlertRule', alertRuleSchema);
