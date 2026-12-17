const mqtt = require('mqtt');
const Device = require('../models/Device');
const SensorReading = require('../models/SensorReading');
const { evaluate } = require('../alertEngine');
const { getIo } = require('../socket/socketManager');

const { SENSORS } = require('../config/sensors');

const getUnit = (type) => SENSORS[type].unit;

const DEVICE_SERIAL_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const SENSOR_LIMITS = Object.fromEntries(
  Object.entries(SENSORS).map(([type, { min, max }]) => [type, [min, max]])
);
let deviceMap = new Map();
let offlineChecker;

const loadDeviceMap = async () => {
  const devices = await Device.find();
  deviceMap = new Map();
  for (let d of devices) {
    deviceMap.set(d.serialNumber, d._id);
  }
  console.log('loaded', devices.length, 'devices into the lookup map');
};

const initMqtt = async () => {
  const brokerUrl = process.env.MQTT_BROKER_URL;
  if (!brokerUrl) {
    console.log('MQTT broker not configured, skipping');
    return;
  }

  // fill the map once when we start up
  await loadDeviceMap();

  // TLS certificate validation stays enabled when using an mqtts:// broker URL.
  const client = mqtt.connect(brokerUrl);

  client.on('connect', () => {
    console.log('connected to the configured MQTT broker');

    // one wildcard subscription catches messages from every device
    // the + means "any serial number can go here"
    client.subscribe('iot/devices/+/sensors', (err) => {
      if (err) console.error('could not subscribe', err);
      else console.log('subscribed to iot/devices/+/sensors');
    });
  });

  // this runs every single time ANY device publishes data
  client.on('message', async (topic, message) => {
    try {
      const match = topic.match(/^iot\/devices\/([A-Za-z0-9._-]{1,64})\/sensors$/);
      if (!match || message.length > 4096) return;
      const serialNumber = match[1];

      // look up the device id from our map first (fast, no db call)
      let deviceId = deviceMap.get(serialNumber);

      // if its a device we havent cached yet, ask the db once and remember it
      if (!deviceId) {
        const device = await Device.findOne({ serialNumber });
        if (!device) {
          console.log('got a message from a device we dont know about:', serialNumber);
          return;
        }
        deviceId = device._id;
        deviceMap.set(serialNumber, deviceId);
      }

      // the message body is json like { temperature: 72.5, humidity: 45 }
      const payload = JSON.parse(message.toString());
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return;

      const types = Object.keys(SENSOR_LIMITS);
      const readingsToSave = types.filter((type) => {
        const value = payload[type];
        const [minimum, maximum] = SENSOR_LIMITS[type];
        return typeof value === 'number'
          && Number.isFinite(value)
          && value >= minimum
          && value <= maximum
          && (type !== 'motion' || value === 0 || value === 1);
      });
      if (readingsToSave.length === 0) return;

      // the device just sent us data so mark it online
      const knownDevice = await Device.findByIdAndUpdate(deviceId, { status: 'online', lastSeen: new Date() });
      if (!knownDevice) {
        // the device was deleted after we cached it: forget it and drop the message
        deviceMap.delete(serialNumber);
        return;
      }

      const io = getIo();
      io.emit('device:status', { deviceId, status: 'online', lastSeen: new Date() });

      // a device can send more than one sensor value at once
      // so we go through each type and save whatever it sent
      for (let type of readingsToSave) {
        // save the reading to mongodb
        const reading = await SensorReading.create({
          deviceId,
          type,
          value: payload[type],
          unit: getUnit(type)
        });

        // send the new reading to everyone - the dashboard shows all devices,
        // and the device detail page just filters for the one it cares about
        io.emit('sensor:update', reading);

        // check if this reading breaks any alert rule
        const newAlerts = await evaluate(reading);
        for (let alert of newAlerts) {
          io.emit('alert:triggered', alert);
        }
      }
    } catch (err) {
      console.error('something went wrong handling the message', err);
    }
  });

  client.on('error', (err) => {
    console.error('mqtt error', err);
  });

  // start checking for devices that went quiet
  startOfflineChecker();
};

// if a device hasnt sent anything for a while we mark it offline
const startOfflineChecker = () => {
  if (offlineChecker) return;
  offlineChecker = setInterval(async () => {
    try {
      // anything that hasnt been seen in the last 60 seconds is offline
      const cutoff = new Date(Date.now() - 60 * 1000);
      const staleDevices = await Device.find({ status: 'online', lastSeen: { $lt: cutoff } });

      const io = getIo();
      for (let d of staleDevices) {
        // Re-check the condition inside the update itself. If the device sent data
        // after the find above, lastSeen is fresh, nothing matches, and it stays online.
        const result = await Device.updateOne(
          { _id: d._id, status: 'online', lastSeen: { $lt: cutoff } },
          { $set: { status: 'offline' } },
        );
        if (result.modifiedCount === 1) {
          io.emit('device:status', { deviceId: d._id, status: 'offline', lastSeen: d.lastSeen });
        }
      }
    } catch (err) {
      console.error('offline check failed', err);
    }
  }, 30000);
  offlineChecker.unref?.();
};

module.exports = { initMqtt };
