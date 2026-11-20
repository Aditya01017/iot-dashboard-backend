// Promote an account after registration. Keep this as an operator-only local command.
// Usage: node makeAdmin.js your@email.com
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('./src/models/User');
const { getMongoUri } = require('./src/config/mongo');

dotenv.config();

const email = typeof process.argv[2] === 'string' ? process.argv[2].trim().toLowerCase() : '';

const run = async () => {
  let exitCode = 0;
  try {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Usage: node makeAdmin.js <valid-email>');
    }
    await mongoose.connect(getMongoUri());
    const user = await User.findOneAndUpdate({ email }, { role: 'admin' }, { new: true });
    if (!user) {
      console.error(`No account found for ${email}. Register the account first.`);
      exitCode = 1;
    } else {
      console.log(`${user.email} is now an admin.`);
    }
  } catch (error) {
    console.error('Admin promotion failed:', error.message);
    exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    process.exitCode = exitCode;
  }
};

run();
