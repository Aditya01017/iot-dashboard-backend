// Every sensor type the platform accepts, with its unit and valid range.
// Add a new sensor here and the API, MQTT ingestion, alert rules and seeds all pick it up.
const SENSORS = {
  temperature: { unit: 'F', min: -100, max: 250 },
  humidity: { unit: '%', min: 0, max: 100 },
  motion: { unit: '', min: 0, max: 1 },
  pressure: { unit: 'hPa', min: 0, max: 200000 },
  light: { unit: 'lux', min: 0, max: 200000 },
};

const SENSOR_TYPES = Object.keys(SENSORS);

module.exports = { SENSORS, SENSOR_TYPES };
