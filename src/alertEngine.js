const Alert = require('./models/Alert');
const AlertRule = require('./models/AlertRule');
const Device = require('./models/Device');
const { sendAlertEmail } = require('./emailService');

const checkCondition = (value, condition, threshold) => {
  if (condition === 'gt') return value > threshold;
  if (condition === 'lt') return value < threshold;
  if (condition === 'gte') return value >= threshold;
  if (condition === 'lte') return value <= threshold;
  if (condition === 'eq') return value === threshold;
  return false;
};

const evaluate = async (reading) => {
  const rules = await AlertRule.find({
    deviceId: reading.deviceId,
    sensorType: reading.type,
    active: true
  });

  const newAlerts = [];

  for (let rule of rules) {
    if (checkCondition(reading.value, rule.condition, rule.threshold)) {
      const device = await Device.findById(reading.deviceId);
      const alert = await Alert.create({
        deviceId: reading.deviceId,
        deviceName: device ? device.name : 'Unknown',
        sensorType: reading.type,
        value: reading.value,
        threshold: rule.threshold,
        condition: rule.condition,
        severity: rule.severity
      });

      // if the rule has an email set, send a (simulated) notification
      if (rule.notifyEmail) sendAlertEmail(rule.notifyEmail, alert);

      newAlerts.push(alert);
    }
  }

  return newAlerts;
};

module.exports = { evaluate };
