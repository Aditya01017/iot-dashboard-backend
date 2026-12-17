const mongoose = require('mongoose');

// when a user logs out we store their token here so it cant be used again
const blacklistedTokenSchema = new mongoose.Schema({
  // looked up by exact value on every authenticated request, so it needs an index
  token: {
    type: String,
    required: true,
    index: true
  },
  expiresAt: {
    type: Date,
    required: true
  }
});

// this tells mongodb to auto delete the token once it would have expired anyway
// so this collection doesnt keep growing forever
blacklistedTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('BlacklistedToken', blacklistedTokenSchema);
