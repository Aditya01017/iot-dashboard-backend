const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const BlacklistedToken = require('../models/BlacklistedToken');
const { corsOrigin } = require('../config/cors');

let io;

const initSocket = (server) => {
  io = new Server(server, {
    cors: { origin: corsOrigin }
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      if (await BlacklistedToken.exists({ token })) return next(new Error('Session expired'));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded.type !== 'access') return next(new Error('Invalid access token'));

      const user = await User.findById(decoded.id).select('_id role +tokenVersion');
      if (!user || decoded.tokenVersion !== user.tokenVersion) return next(new Error('Session expired'));

      socket.data.userId = String(user._id);
      socket.data.role = user.role;
      next();
    } catch {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    console.log('client connected', socket.id);

    socket.on('subscribe:device', ({ deviceId }) => {
      socket.join(deviceId);
    });

    socket.on('unsubscribe:device', ({ deviceId }) => {
      socket.leave(deviceId);
    });

    socket.on('disconnect', () => {
      console.log('client disconnected', socket.id);
    });
  });
};

const getIo = () => io;

module.exports = { initSocket, getIo };
