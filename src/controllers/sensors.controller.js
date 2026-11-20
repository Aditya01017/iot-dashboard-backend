const mongoose = require('mongoose');
const SensorReading = require('../models/SensorReading');
const { isObjectId, parsePositiveInteger, validDateRange } = require('../utils/requestValidation');

const sensorTypes = ['temperature', 'humidity', 'motion', 'pressure'];
const reportError = (error, res) => {
  if (error.name === 'CastError' || error.name === 'ValidationError') {
    return res.status(400).json({ success: false, message: 'Sensor query is invalid.' });
  }
  console.error('Sensor request failed:', error.message);
  return res.status(500).json({ success: false, message: 'Unable to process the sensor request.' });
};
const applyDateRange = (query, from, to, field = 'timestamp') => {
  const range = validDateRange(from, to);
  if (!range) return false;
  if (range.start || range.end) {
    query[field] = {};
    if (range.start) query[field].$gte = range.start;
    if (range.end) query[field].$lte = range.end;
  }
  return true;
};
const csvCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

exports.getLatest = async (req, res) => {
  const { deviceId } = req.params;
  if (!isObjectId(deviceId)) return res.status(400).json({ success: false, message: 'Invalid device id.' });
  try {
    const readings = await Promise.all(sensorTypes.map((type) => (
      SensorReading.findOne({ deviceId, type }).sort({ timestamp: -1 }).lean()
    )));
    return res.status(200).json({ success: true, readings: readings.filter(Boolean) });
  } catch (error) {
    return reportError(error, res);
  }
};

exports.getHistory = async (req, res) => {
  const { deviceId } = req.params;
  if (!isObjectId(deviceId)) return res.status(400).json({ success: false, message: 'Invalid device id.' });
  const page = parsePositiveInteger(req.query.page, 1, Number.MAX_SAFE_INTEGER);
  const limit = parsePositiveInteger(req.query.limit, 50, 500);
  if (!page || !limit) return res.status(400).json({ success: false, message: 'Page must be positive and limit must be between 1 and 500.' });
  if (req.query.type !== undefined && !sensorTypes.includes(req.query.type)) {
    return res.status(400).json({ success: false, message: 'Invalid sensor type.' });
  }
  const query = { deviceId };
  if (req.query.type) query.type = req.query.type;
  if (!applyDateRange(query, req.query.from, req.query.to)) {
    return res.status(400).json({ success: false, message: 'Invalid date range.' });
  }
  try {
    const skip = (page - 1) * limit;
    const [total, readings] = await Promise.all([
      SensorReading.countDocuments(query),
      SensorReading.find(query).sort({ timestamp: -1 }).skip(skip).limit(limit).lean(),
    ]);
    return res.status(200).json({ success: true, readings, total, page, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    return reportError(error, res);
  }
};

exports.getTypes = async (req, res) => {
  const { deviceId } = req.params;
  if (!isObjectId(deviceId)) return res.status(400).json({ success: false, message: 'Invalid device id.' });
  try {
    const types = await SensorReading.distinct('type', { deviceId });
    return res.status(200).json({ success: true, types });
  } catch (error) {
    return reportError(error, res);
  }
};

exports.getAggregate = async (req, res) => {
  const { deviceId, type, bucket = 'hour', from, to } = req.query;
  const buckets = ['minute', 'hour', 'day', 'week', 'month', 'quarter', 'year'];
  if (deviceId && !isObjectId(deviceId)) return res.status(400).json({ success: false, message: 'Invalid device id.' });
  if (type && !sensorTypes.includes(type)) return res.status(400).json({ success: false, message: 'Invalid sensor type.' });
  if (!buckets.includes(bucket)) return res.status(400).json({ success: false, message: 'Invalid time bucket.' });
  const match = {};
  if (deviceId) match.deviceId = new mongoose.Types.ObjectId(deviceId);
  if (type) match.type = type;
  if (!applyDateRange(match, from, to)) return res.status(400).json({ success: false, message: 'Invalid date range.' });
  try {
    const data = await SensorReading.aggregate([
      { $match: match },
      { $group: {
        _id: { $dateTrunc: { date: '$timestamp', unit: bucket } },
        avg: { $avg: '$value' },
        min: { $min: '$value' },
        max: { $max: '$value' },
      } },
      { $sort: { _id: 1 } },
      { $limit: 10000 },
    ]);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return reportError(error, res);
  }
};

exports.exportData = async (req, res) => {
  const { deviceId, type, from, to } = req.query;
  if (deviceId && !isObjectId(deviceId)) return res.status(400).json({ success: false, message: 'Invalid device id.' });
  if (type && !sensorTypes.includes(type)) return res.status(400).json({ success: false, message: 'Invalid sensor type.' });
  const query = {};
  if (deviceId) query.deviceId = deviceId;
  if (type) query.type = type;
  if (!applyDateRange(query, from, to)) return res.status(400).json({ success: false, message: 'Invalid date range.' });
  try {
    const readings = await SensorReading.find(query).sort({ timestamp: 1 }).limit(10000).lean();
    const rows = ['timestamp,deviceId,type,value,unit'];
    for (const reading of readings) {
      rows.push([
        reading.timestamp.toISOString(), reading.deviceId, reading.type,
        reading.value, reading.unit,
      ].map(csvCell).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sensor-data.csv"');
    return res.status(200).send(rows.join('\r\n'));
  } catch (error) {
    return reportError(error, res);
  }
};
