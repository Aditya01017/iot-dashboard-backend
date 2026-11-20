const dotenv = require('dotenv')
dotenv.config()

const http = require('http')
const mongoose = require('mongoose')
const app = require('./src/app')
const { initSocket } = require('./src/socket/socketManager')
const { initMqtt } = require('./src/mqtt/mqttClient')
const { getMongoUri } = require('./src/config/mongo')

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters')
}

const server = http.createServer(app)

// attach socket.io to the http server
initSocket(server)

const PORT = process.env.PORT || 5000

mongoose.connect(getMongoUri())
  .then(() => {
    console.log('MongoDB connected successfully')

    // start the mqtt subscriber after the db is ready
    initMqtt()

    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`)
    })
  })
  .catch((error) => {
    console.error('MongoDB connection failed:', error.message)
    process.exit(1)
  })
