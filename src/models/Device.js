const mongoose = require('mongoose');

const deviceSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true
  },
  // serial number is how we match an MQTT message to this device
  serialNumber: {
    type: String,
    required: true,
    unique: true
  },
  type: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['online', 'offline', 'idle'],
    default: 'offline'
  },
  location: {
    type: String,
  },
  lastSeen: {
    type: Date,
    default: Date.now
  },
  firmware: {
    type: String,
  },
  ipAddress: {
    type: String,
  },
  meta: {
    type: Object,
    default: {}
  }
}, { timestamps: true });

module.exports = mongoose.model('Device', deviceSchema);
