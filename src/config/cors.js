const configuredOrigins = process.env.CORS_ORIGINS || 'http://localhost:5173';

const allowedOrigins = new Set(
  configuredOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

const corsOrigin = (origin, callback) => {
  if (!origin || allowedOrigins.has(origin)) return callback(null, true);
  return callback(null, false);
};

module.exports = { allowedOrigins, corsOrigin };
