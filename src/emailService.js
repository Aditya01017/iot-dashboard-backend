const nodemailer = require('nodemailer');

const isEmailConfigured = () => Boolean(
  process.env.EMAIL_HOST
  && process.env.EMAIL_USER
  && process.env.EMAIL_PASS
  && process.env.EMAIL_FROM,
);

const createTransport = () => nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: Number(process.env.EMAIL_PORT || 587),
  secure: process.env.EMAIL_SECURE === 'true',
  auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
});

const sendPasswordResetEmail = async (to, resetUrl) => {
  if (!isEmailConfigured()) throw new Error('SMTP is not configured');
  await createTransport().sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject: 'Reset your IoT Dashboard password',
    text: `Use this link within 10 minutes to reset your password: ${resetUrl}`,
    html: `<p>Use this link within 10 minutes to reset your password:</p><p><a href="${resetUrl}">Reset password</a></p>`,
  });
};

// Alert delivery stays a clearly labeled demo stub; password reset uses real SMTP.
const sendAlertEmail = (to, alert) => {
  if (!to) return;
  console.log(`[SIMULATED EMAIL] to ${to} -> ALERT: ${alert.deviceName} ${alert.sensorType} = ${alert.value} (rule: ${alert.condition} ${alert.threshold}, ${alert.severity})`);
};

module.exports = { isEmailConfigured, sendPasswordResetEmail, sendAlertEmail };
