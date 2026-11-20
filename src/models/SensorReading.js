const mongoose = require('mongoose');

const sensorReadingSchema = new mongoose.Schema({
  deviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Device',
    required: true
  },
  type: {
    type: String,
    enum: ['temperature', 'humidity', 'motion', 'pressure'],
    required: true
  },
  value: {
    type: Number,
    required: true
  },
  unit: {
    type: String
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

sensorReadingSchema.index({ deviceId: 1, timestamp: -1 });

module.exports = mongoose.model('SensorReading', sensorReadingSchema);
