const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const { corsOrigin } = require('./config/cors')
const authRoutes = require('./routes/authRoutes')
const devicesRoutes = require('./routes/devices.routes')
const sensorsRoutes = require('./routes/sensors.routes')
const alertsRoutes = require('./routes/alerts.routes')

const app = express()

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({ origin: corsOrigin }))
app.use(express.json({ limit: '100kb' }))
app.use(express.urlencoded({ extended: false, limit: '100kb' }))

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});
app.use('/api', apiLimiter)

app.use('/api/auth', authRoutes)
app.use('/api/devices', devicesRoutes)
app.use('/api/sensors', sensorsRoutes)
app.use('/api/alerts', alertsRoutes)

app.get('/', (req, res) => {
  res.json({ message: 'IoT Dashboard API is running' })
})

module.exports = app
