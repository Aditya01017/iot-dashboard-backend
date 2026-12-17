const Device = require('../models/Device');
const SensorReading = require('../models/SensorReading');
const AlertRule = require('../models/AlertRule');
const Alert = require('../models/Alert');
const { escapeRegex, isObjectId, isPlainObject, parsePositiveInteger } = require('../utils/requestValidation');

const allowedFields = ['name', 'serialNumber', 'type', 'location', 'firmware', 'ipAddress', 'meta', 'status'];
const getErrorResponse = (error, res, operation) => {
  if (error.code === 11000) return res.status(409).json({ success: false, message: 'A device with that name or serial number already exists.' });
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Device details are invalid.' });
  }
  console.error(`${operation} failed:`, error.message);
  return res.status(500).json({ success: false, message: 'Unable to process the device request.' });
};

const selectDeviceFields = (body, creating = false) => {
  if (!isPlainObject(body)) return null;
  const fields = {};
  for (const key of allowedFields) {
    if (Object.hasOwn(body, key)) fields[key] = body[key];
  }
  if (creating && ['name', 'serialNumber', 'type'].some((key) => typeof fields[key] !== 'string' || !fields[key].trim())) return null;
  for (const key of ['name', 'serialNumber', 'type', 'location', 'firmware', 'ipAddress']) {
    if (fields[key] !== undefined && (typeof fields[key] !== 'string' || fields[key].trim().length > 120)) return null;
    if (typeof fields[key] === 'string') fields[key] = fields[key].trim();
  }
  if (fields.meta !== undefined && !isPlainObject(fields.meta)) return null;
  if (fields.status !== undefined && !['online', 'offline', 'idle'].includes(fields.status)) return null;
  return fields;
};

exports.getDevices = async (req, res) => {
  try {
    const page = parsePositiveInteger(req.query.page, 1, Number.MAX_SAFE_INTEGER);
    const limit = parsePositiveInteger(req.query.limit, 20, 100);
    if (!page || !limit) return res.status(400).json({ success: false, message: 'Page and limit must be positive integers; limit cannot exceed 100.' });

    const { status, search, type } = req.query;
    if (status !== undefined && !['ALL', 'online', 'offline', 'idle'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid device status.' });
    }
    if (type !== undefined && (typeof type !== 'string' || type.length > 80)) {
      return res.status(400).json({ success: false, message: 'Invalid device type.' });
    }
    if (search !== undefined && (typeof search !== 'string' || search.length > 100)) {
      return res.status(400).json({ success: false, message: 'Search text must be 100 characters or fewer.' });
    }

    const query = {};
    if (status && status !== 'ALL') query.status = status;
    if (type) query.type = type;
    if (search) query.name = { $regex: escapeRegex(search), $options: 'i' };

    const skip = (page - 1) * limit;
    const [total, devices] = await Promise.all([
      Device.countDocuments(query),
      Device.find(query).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    ]);
    return res.status(200).json({ success: true, devices, total, page, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    return getErrorResponse(error, res, 'Listing devices');
  }
};

exports.getDevice = async (req, res) => {
  if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid device id.' });
  try {
    const device = await Device.findById(req.params.id).lean();
    if (!device) return res.status(404).json({ success: false, message: 'Device not found.' });
    return res.status(200).json({ success: true, data: device });
  } catch (error) {
    return getErrorResponse(error, res, 'Reading device');
  }
};

exports.createDevice = async (req, res) => {
  const fields = selectDeviceFields(req.body, true);
  if (!fields) return res.status(400).json({ success: false, message: 'Provide valid name, serial number, type, and optional device details.' });
  try {
    const device = await Device.create(fields);
    return res.status(201).json({ success: true, device });
  } catch (error) {
    return getErrorResponse(error, res, 'Creating device');
  }
};

exports.updateDevice = async (req, res) => {
  if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid device id.' });
  const fields = selectDeviceFields(req.body);
  if (!fields || Object.keys(fields).length === 0) return res.status(400).json({ success: false, message: 'Provide valid device fields to update.' });
  try {
    const device = await Device.findByIdAndUpdate(req.params.id, { $set: fields }, { new: true, runValidators: true });
    if (!device) return res.status(404).json({ success: false, message: 'Device not found.' });
    return res.status(200).json({ success: true, device });
  } catch (error) {
    return getErrorResponse(error, res, 'Updating device');
  }
};

exports.deleteDevice = async (req, res) => {
  if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid device id.' });
  try {
    const device = await Device.findByIdAndDelete(req.params.id);
    if (!device) return res.status(404).json({ success: false, message: 'Device not found.' });
    // MongoDB has no foreign keys, so remove the device's readings, rules and alerts here.
    await Promise.all([
      SensorReading.deleteMany({ deviceId: device._id }),
      AlertRule.deleteMany({ deviceId: device._id }),
      Alert.deleteMany({ deviceId: device._id }),
    ]);
    return res.status(200).json({ success: true, message: 'Device deleted.' });
  } catch (error) {
    return getErrorResponse(error, res, 'Deleting device');
  }
};

exports.getDevicesSummary = async (req, res) => {
  try {
    const [total, online, offline, idle] = await Promise.all([
      Device.countDocuments(),
      Device.countDocuments({ status: 'online' }),
      Device.countDocuments({ status: 'offline' }),
      Device.countDocuments({ status: 'idle' }),
    ]);
    return res.status(200).json({ success: true, data: { total, online, offline, idle } });
  } catch (error) {
    return getErrorResponse(error, res, 'Summarizing devices');
  }
};

exports.updateDeviceStatus = async (req, res) => {
  if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid device id.' });
  const statusMap = { active: 'online', inactive: 'offline', online: 'online', offline: 'offline', idle: 'idle' };
  const status = isPlainObject(req.body) ? statusMap[req.body.status] : undefined;
  if (!status) return res.status(400).json({ success: false, message: 'Status must be active, inactive, online, offline, or idle.' });
  try {
    const device = await Device.findByIdAndUpdate(req.params.id, { $set: { status } }, { new: true, runValidators: true });
    if (!device) return res.status(404).json({ success: false, message: 'Device not found.' });
    return res.status(200).json({ success: true, device });
  } catch (error) {
    return getErrorResponse(error, res, 'Updating device status');
  }
};
