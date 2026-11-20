const mongoose = require('mongoose');

const alertRuleSchema = new mongoose.Schema({
  deviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Device',
    required: true
  },
  sensorType: {
    type: String,
    enum: ['temperature', 'humidity', 'motion', 'pressure'],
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

module.exports = mongoose.model('AlertRule', alertRuleSchema);
