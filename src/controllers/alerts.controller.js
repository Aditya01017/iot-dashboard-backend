const Alert = require('../models/Alert');
const AlertRule = require('../models/AlertRule');
const { isObjectId, isPlainObject, parsePositiveInteger, validDateRange } = require('../utils/requestValidation');

const sensorTypes = ['temperature', 'humidity', 'motion', 'pressure'];
const severities = ['info', 'warning', 'critical'];
const conditions = ['gt', 'lt', 'gte', 'lte', 'eq'];
const reportError = (error, res, operation) => {
  if (error.code === 11000) return res.status(409).json({ success: false, message: 'This alert rule already exists.' });
  if (error.name === 'CastError' || error.name === 'ValidationError') {
    return res.status(400).json({ success: false, message: 'Alert details are invalid.' });
  }
  console.error(`${operation} failed:`, error.message);
  return res.status(500).json({ success: false, message: 'Unable to process the alert request.' });
};
const validDateFilter = (filter, from, to) => {
  const range = validDateRange(from, to);
  if (!range) return false;
  if (range.start || range.end) {
    filter.triggeredAt = {};
    if (range.start) filter.triggeredAt.$gte = range.start;
    if (range.end) filter.triggeredAt.$lte = range.end;
  }
  return true;
};
const ruleFields = (body, creating = false) => {
  if (!isPlainObject(body)) return null;
  const fields = {};
  for (const key of ['deviceId', 'sensorType', 'condition', 'threshold', 'severity', 'active', 'notifyEmail']) {
    if (Object.hasOwn(body, key)) fields[key] = body[key];
  }
  if (creating && ['deviceId', 'sensorType', 'condition', 'threshold'].some((key) => fields[key] === undefined)) return null;
  if (fields.deviceId !== undefined && !isObjectId(fields.deviceId)) return null;
  if (fields.sensorType !== undefined && !sensorTypes.includes(fields.sensorType)) return null;
  if (fields.condition !== undefined && !conditions.includes(fields.condition)) return null;
  if (fields.threshold !== undefined && (typeof fields.threshold !== 'number' || !Number.isFinite(fields.threshold))) return null;
  if (fields.severity !== undefined && !severities.includes(fields.severity)) return null;
  if (fields.active !== undefined && typeof fields.active !== 'boolean') return null;
  if (fields.notifyEmail !== undefined && (typeof fields.notifyEmail !== 'string' || fields.notifyEmail.length > 254)) return null;
  return fields;
};

exports.getAlerts = async (req, res) => {
  const { deviceId, severity, acknowledged, from, to } = req.query;
  const page = parsePositiveInteger(req.query.page, 1, 1000000);
  const limit = parsePositiveInteger(req.query.limit, 20, 100);
  if (!page || !limit) return res.status(400).json({ success: false, message: 'Page must be positive and limit must be between 1 and 100.' });
  if (deviceId && !isObjectId(deviceId)) return res.status(400).json({ success: false, message: 'Invalid device id.' });
  if (severity && !severities.includes(severity)) return res.status(400).json({ success: false, message: 'Invalid alert severity.' });
  if (acknowledged !== undefined && !['true', 'false'].includes(acknowledged)) return res.status(400).json({ success: false, message: 'acknowledged must be true or false.' });
  const query = {};
  if (deviceId) query.deviceId = deviceId;
  if (severity) query.severity = severity;
  if (acknowledged !== undefined) query.acknowledged = acknowledged === 'true';
  if (!validDateFilter(query, from, to)) return res.status(400).json({ success: false, message: 'Invalid date range.' });
  try {
    const currentPage = page;
    const [total, alerts] = await Promise.all([
      Alert.countDocuments(query),
      Alert.find(query).sort({ triggeredAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    ]);
    return res.status(200).json({ success: true, alerts, totalPages: Math.ceil(total / limit), currentPage, total });
  } catch (error) {
    return reportError(error, res, 'Listing alerts');
  }
};

exports.acknowledgeAlert = async (req, res) => {
  if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid alert id.' });
  try {
    const alert = await Alert.findByIdAndUpdate(req.params.id, { $set: { acknowledged: true } }, { new: true });
    if (!alert) return res.status(404).json({ success: false, message: 'Alert not found.' });
    return res.status(200).json({ success: true, alert });
  } catch (error) {
    return reportError(error, res, 'Acknowledging alert');
  }
};

exports.deleteAlert = async (req, res) => {
  if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid alert id.' });
  try {
    const alert = await Alert.findByIdAndDelete(req.params.id);
    if (!alert) return res.status(404).json({ success: false, message: 'Alert not found.' });
    return res.status(200).json({ success: true, message: 'Alert deleted.' });
  } catch (error) {
    return reportError(error, res, 'Deleting alert');
  }
};

exports.getRules = async (req, res) => {
  const { deviceId, sensorType, active } = req.query;
  if (deviceId && !isObjectId(deviceId)) return res.status(400).json({ success: false, message: 'Invalid device id.' });
  if (sensorType && !sensorTypes.includes(sensorType)) return res.status(400).json({ success: false, message: 'Invalid sensor type.' });
  if (active !== undefined && !['true', 'false'].includes(active)) return res.status(400).json({ success: false, message: 'active must be true or false.' });
  const query = {};
  if (deviceId) query.deviceId = deviceId;
  if (sensorType) query.sensorType = sensorType;
  if (active !== undefined) query.active = active === 'true';
  try {
    const rules = await AlertRule.find(query).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ success: true, rules });
  } catch (error) {
    return reportError(error, res, 'Listing alert rules');
  }
};

exports.createRule = async (req, res) => {
  const fields = ruleFields(req.body, true);
  if (!fields) return res.status(400).json({ success: false, message: 'Provide a valid device, sensor type, condition, and numeric threshold.' });
  try {
    const rule = await AlertRule.create(fields);
    return res.status(201).json({ success: true, rule });
  } catch (error) {
    return reportError(error, res, 'Creating alert rule');
  }
};

exports.updateRule = async (req, res) => {
  if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid rule id.' });
  const fields = ruleFields(req.body);
  if (!fields || Object.keys(fields).length === 0) return res.status(400).json({ success: false, message: 'Provide valid alert rule fields.' });
  try {
    const rule = await AlertRule.findByIdAndUpdate(req.params.id, { $set: fields }, { new: true, runValidators: true });
    if (!rule) return res.status(404).json({ success: false, message: 'Rule not found.' });
    return res.status(200).json({ success: true, rule });
  } catch (error) {
    return reportError(error, res, 'Updating alert rule');
  }
};

exports.toggleRule = async (req, res) => {
  if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid rule id.' });
  if (!isPlainObject(req.body) || typeof req.body.active !== 'boolean') return res.status(400).json({ success: false, message: 'active must be a boolean.' });
  try {
    const rule = await AlertRule.findByIdAndUpdate(req.params.id, { $set: { active: req.body.active } }, { new: true });
    if (!rule) return res.status(404).json({ success: false, message: 'Rule not found.' });
    return res.status(200).json({ success: true, rule });
  } catch (error) {
    return reportError(error, res, 'Toggling alert rule');
  }
};

exports.deleteRule = async (req, res) => {
  if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid rule id.' });
  try {
    const rule = await AlertRule.findByIdAndDelete(req.params.id);
    if (!rule) return res.status(404).json({ success: false, message: 'Rule not found.' });
    return res.status(200).json({ success: true, message: 'Rule deleted.' });
  } catch (error) {
    return reportError(error, res, 'Deleting alert rule');
  }
};
