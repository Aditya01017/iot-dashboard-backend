const DEFAULT_MONGO_URI = 'mongodb://127.0.0.1:27017/iot-dashboard';

const getMongoUri = () => process.env.MONGO_URI || DEFAULT_MONGO_URI;

module.exports = {
  DEFAULT_MONGO_URI,
  getMongoUri,
};
