const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
  deviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Device',
    required: true
  },
  deviceName: {
    type: String,
    required: true
  },
  sensorType: {
    type: String,
    required: true
  },
  value: {
    type: Number,
    required: true
  },
  threshold: {
    type: Number,
    required: true
  },
  condition: {
    type: String,
    enum: ['gt', 'lt', 'gte', 'lte', 'eq'],
    required: true
  },
  severity: {
    type: String,
    enum: ['info', 'warning', 'critical'],
    default: 'warning'
  },
  acknowledged: {
    type: Boolean,
    default: false
  },
  triggeredAt: {
    type: Date,
    default: Date.now
  }
});

// The alert list is always sorted newest first, with or without a device filter.
alertSchema.index({ triggeredAt: -1 });
alertSchema.index({ deviceId: 1, triggeredAt: -1 });

module.exports = mongoose.model('Alert', alertSchema);
