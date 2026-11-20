const mongoose = require('mongoose');
const dotenv = require('dotenv');
const Device = require('./src/models/Device');
const { getMongoUri } = require('./src/config/mongo');

dotenv.config();

const seedDevices = [
  { name: 'Generator Module A1', serialNumber: 'SN-001', type: 'Generator Module', location: 'Zone A', firmware: 'v1.4' },
  { name: 'HVAC Unit B2', serialNumber: 'SN-002', type: 'HVAC Unit', location: 'Zone B', firmware: 'v1.1' },
  { name: 'Sensor Array C3', serialNumber: 'SN-003', type: 'Sensor Array', location: 'External', firmware: 'v2.0' },
  { name: 'Pump Station D4', serialNumber: 'SN-004', type: 'Pump Station', location: 'Water Plant', firmware: 'v1.5' },
  { name: 'Conveyor Motor E5', serialNumber: 'SN-005', type: 'Conveyor Motor', location: 'Assembly', firmware: 'v3.1' },
];

const run = async () => {
  try {
    await mongoose.connect(getMongoUri());
    const operations = seedDevices.map((device) => ({
      updateOne: {
        filter: { serialNumber: device.serialNumber },
        update: { $setOnInsert: { ...device, status: 'offline' } },
        upsert: true,
      },
    }));
    const result = await Device.bulkWrite(operations);
    console.log(`Added ${result.upsertedCount} sample devices; existing devices were preserved.`);
  } catch (error) {
    console.error('Device seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

run();
