const mongoose = require('mongoose');
const dotenv = require('dotenv');
const Device = require('./src/models/Device');
const SensorReading = require('./src/models/SensorReading');
const { getMongoUri } = require('./src/config/mongo');

dotenv.config();

const { SENSORS, SENSOR_TYPES: types } = require('./src/config/sensors');

const units = Object.fromEntries(types.map((type) => [type, SENSORS[type].unit]));
const sampleValue = (type, deviceIndex, hourIndex) => {
  const seed = (deviceIndex + 1) * 37 + (hourIndex + 1) * 19;
  if (type === 'temperature') return 65 + (seed % 21);
  if (type === 'humidity') return 40 + (seed % 31);
  if (type === 'motion') return seed % 4 === 0 ? 1 : 0;
  if (type === 'light') return 200 + (seed % 601);
  return 1000 + (seed % 51);
};

const run = async () => {
  try {
    await mongoose.connect(getMongoUri());
    const devices = await Device.find().select('_id').lean();
    if (devices.length === 0) {
      throw new Error('No devices found. Run node seedDevices.js first.');
    }

    const currentHour = Math.floor(Date.now() / 3600000) * 3600000;
    const operations = [];
    devices.forEach((device, deviceIndex) => {
      types.forEach((type) => {
        for (let hourIndex = 0; hourIndex < 24; hourIndex += 1) {
          const timestamp = new Date(currentHour - hourIndex * 3600000);
          operations.push({
            updateOne: {
              filter: { deviceId: device._id, type, timestamp },
              update: {
                $setOnInsert: {
                  deviceId: device._id,
                  type,
                  value: sampleValue(type, deviceIndex, hourIndex),
                  unit: units[type],
                  timestamp,
                },
              },
              upsert: true,
            },
          });
        }
      });
    });

    const result = await SensorReading.bulkWrite(operations, { ordered: false });
    console.log(`Added ${result.upsertedCount} sample readings; existing readings were preserved.`);
  } catch (error) {
    console.error('Sensor seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

run();
