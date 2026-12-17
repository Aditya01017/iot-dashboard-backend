const mongoose = require('mongoose');
const { SENSOR_TYPES } = require('../config/sensors');

const sensorReadingSchema = new mongoose.Schema({
  deviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Device',
    required: true
  },
  type: {
    type: String,
    enum: SENSOR_TYPES,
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

// Device history without a type filter: equality on deviceId, sort on timestamp.
sensorReadingSchema.index({ deviceId: 1, timestamp: -1 });
// "Latest reading per type" and history filtered by type: equality (deviceId, type),
// then sort/range on timestamp (the ESR rule: Equality, Sort, Range).
sensorReadingSchema.index({ deviceId: 1, type: 1, timestamp: -1 });
// Retention: a TTL index makes MongoDB delete readings older than 30 days on its own
// (a background job checks about once a minute). Without it, 40+ devices sending
// 5 sensors every 3 seconds would add ~5.8 million readings a day, forever.
const READING_RETENTION_DAYS = 30;
sensorReadingSchema.index(
  { timestamp: 1 },
  { name: 'reading_ttl', expireAfterSeconds: READING_RETENTION_DAYS * 24 * 60 * 60 }
);

module.exports = mongoose.model('SensorReading', sensorReadingSchema);
