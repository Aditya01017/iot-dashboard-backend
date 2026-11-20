// Measures local MQTT publish -> MongoDB save -> authenticated Socket.IO latency.
// Requires a running MongoDB, local MQTT broker, API, and a valid admin access token.
// Usage: IOT_BENCHMARK_TOKEN=<access-token> node latencyBenchmark.js
require('dotenv').config();

const crypto = require('crypto');
const mongoose = require('mongoose');
const mqtt = require('mqtt');
const { io } = require('socket.io-client');
const Device = require('./src/models/Device');
const SensorReading = require('./src/models/SensorReading');
const { getMongoUri } = require('./src/config/mongo');

const sampleCount = 30;
const brokerUrl = process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883';
const apiUrl = `http://localhost:${process.env.PORT || 5001}`;
const sentAt = new Map();
const results = [];
const serialNumber = `BENCH-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
let device;
let socket;
let client;
let nextSample = 0;
let completed = false;
let timeout;

const close = async (exitCode, message) => {
  if (completed) return;
  completed = true;
  clearTimeout(timeout);
  if (message) (exitCode ? console.error : console.log)(message);
  socket?.disconnect();
  if (client) client.end(true);
  try {
    if (device) {
      await SensorReading.deleteMany({ deviceId: device._id });
      await Device.deleteOne({ _id: device._id });
    }
  } finally {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    process.exitCode = exitCode;
  }
};

const publishNext = () => {
  if (completed || nextSample >= sampleCount) return;
  const value = 200 + nextSample;
  sentAt.set(value, process.hrtime.bigint());
  client.publish(`iot/devices/${serialNumber}/sensors`, JSON.stringify({ temperature: value }), (error) => {
    if (error) close(1, `MQTT publish failed: ${error.message}`);
  });
  nextSample += 1;
};

const start = async () => {
  if (!process.env.IOT_BENCHMARK_TOKEN) throw new Error('Set IOT_BENCHMARK_TOKEN to a valid admin access token.');
  await mongoose.connect(getMongoUri());
  device = await Device.create({ name: `Temporary latency benchmark ${serialNumber}`, serialNumber, type: 'Benchmark Sensor' });

  socket = io(apiUrl, { auth: { token: process.env.IOT_BENCHMARK_TOKEN }, transports: ['websocket'] });
  client = mqtt.connect(brokerUrl);
  let socketReady = false;
  let mqttReady = false;
  let started = false;
  const maybeStart = () => {
    if (socketReady && mqttReady && !started) {
      started = true;
      setTimeout(publishNext, 300);
    }
  };

  socket.on('connect', () => { socketReady = true; maybeStart(); });
  socket.on('connect_error', (error) => close(1, `Socket.IO connection failed: ${error.message}`));
  client.on('connect', () => { mqttReady = true; maybeStart(); });
  client.on('error', (error) => close(1, `MQTT connection failed: ${error.message}`));

  socket.on('sensor:update', (reading) => {
    if (String(reading.deviceId) !== String(device._id) || !sentAt.has(reading.value)) return;
    results.push(Number(process.hrtime.bigint() - sentAt.get(reading.value)) / 1e6);
    sentAt.delete(reading.value);
    if (results.length < sampleCount) setTimeout(publishNext, 100);
    else {
      const sorted = [...results].sort((a, b) => a - b);
      const average = results.reduce((sum, sample) => sum + sample, 0) / results.length;
      const percentile95 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
      close(0, `samples=${results.length} median=${sorted[Math.floor(sorted.length / 2)].toFixed(1)}ms avg=${average.toFixed(1)}ms p95=${percentile95.toFixed(1)}ms`);
    }
  });

  timeout = setTimeout(() => close(1, 'Benchmark timed out. Check MongoDB, the local MQTT broker, API, and token.'), 30000);
};

start().catch((error) => close(1, `Benchmark failed: ${error.message}`));
