// pretends to be the registered IoT devices, sending sensor data over MQTT.
// it reads the device list from mongodb so any device i add in the dashboard
// automatically starts sending data too.
const mqtt = require('mqtt');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const Device = require('./src/models/Device');
const { getMongoUri } = require('./src/config/mongo');

dotenv.config();

const brokerUrl = process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883';

// helper to make a random number between min and max with 2 decimals
const rand = (min, max) => parseFloat((Math.random() * (max - min) + min).toFixed(2));

const connectWithRetry = async (uri, retries = 10) => {
  for (let i = 0; i < retries; i++) {
    try {
      await mongoose.connect(uri);
      return;
    } catch {
      console.log(`mongo not ready, retrying (${i + 1}/${retries})...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('could not connect to mongo');
};

const start = async () => {
  await connectWithRetry(getMongoUri());
  console.log('simulator connected to the database');

  const client = mqtt.connect(brokerUrl);

  client.on('connect', () => {
    console.log('simulator connected to the configured MQTT broker');

    // every 3 seconds send data for every device currently in the database
    setInterval(async () => {
      const devices = await Device.find();
      for (let d of devices) {
        const payload = {
          temperature: rand(60, 90),
          humidity: rand(30, 70),
          pressure: rand(1000, 1050),
          motion: Math.random() > 0.7 ? 1 : 0,
          light: rand(200, 800)
        };

        const topic = `iot/devices/${d.serialNumber}/sensors`;
        client.publish(topic, JSON.stringify(payload));
      }
      console.log(`sent readings for ${devices.length} devices`);
    }, 3000);
  });

  client.on('error', (err) => {
    console.error('simulator error', err);
  });
};

start();
