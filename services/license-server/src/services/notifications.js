const nodemailer = require('nodemailer');
const logger = require('./logger');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT, 10) || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    logger.info('SMTP not configured. Email notifications will be logged to console.');
    return null;
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return transporter;
}

async function sendMail(to, subject, text, html) {
  const transport = getTransporter();
  const from = process.env.SMTP_FROM || 'license@revexl.com';

  if (!transport) {
    logger.info(`[EMAIL] To: ${to} | Subject: ${subject}`);
    logger.info(`[EMAIL] Body: ${text}`);
    return;
  }

  try {
    await transport.sendMail({ from, to, subject, text, html: html || text });
    logger.info(`Email sent to ${to}: ${subject}`);
  } catch (err) {
    logger.error(`Failed to send email to ${to}: ${err.message}`);
  }
}

async function sendExpiryWarning(client, license, daysRemaining) {
  const subject = `License Expiry Warning - ${daysRemaining} days remaining`;
  const text = [
    `Dear ${client.name},`,
    '',
    `Your Ancorh license (${license.licenseId}) for tier "${license.tier}" will expire in ${daysRemaining} days.`,
    `Expiry date: ${license.expiresAt ? license.expiresAt.toISOString().split('T')[0] : 'N/A'}`,
    '',
    'Please contact your account representative to renew your license.',
    '',
    'Regards,',
    'Ancorh License Server',
  ].join('\n');

  await sendMail(client.contactEmail, subject, text);
}

async function sendLicenseCreated(client, license) {
  const subject = `Your Ancorh License Has Been Created`;
  const text = [
    `Dear ${client.name},`,
    '',
    `Your Ancorh license has been created successfully.`,
    '',
    `License ID: ${license.licenseId}`,
    `License Key: ${license.licenseKey}`,
    `Tier: ${license.tier}`,
    `User Limit: ${license.userLimit}`,
    `Perpetual: ${license.perpetual ? 'Yes' : 'No'}`,
    license.expiresAt ? `Expires: ${license.expiresAt.toISOString().split('T')[0]}` : '',
    '',
    'Please keep your license key secure.',
    '',
    'Regards,',
    'Ancorh License Server',
  ].filter(Boolean).join('\n');

  await sendMail(client.contactEmail, subject, text);
}

async function sendLicenseRevoked(client, license) {
  const subject = `Ancorh License Revoked - ${license.licenseId}`;
  const text = [
    `Dear ${client.name},`,
    '',
    `Your Ancorh license (${license.licenseId}) has been revoked.`,
    `Reason: ${license.revokeReason || 'Not specified'}`,
    '',
    'If you believe this is an error, please contact support.',
    '',
    'Regards,',
    'Ancorh License Server',
  ].join('\n');

  await sendMail(client.contactEmail, subject, text);
}

async function sendViolationAlert(adminEmail, violation) {
  const subject = `License Violation Alert`;
  const text = [
    'A user limit violation has been detected:',
    '',
    `License: ${violation.licenseId || 'Unknown'}`,
    `Active Users: ${violation.activeUsers}`,
    `User Limit: ${violation.userLimit}`,
    `Overage: ${violation.activeUsers - violation.userLimit}`,
    '',
    'Please review the license and take appropriate action.',
    '',
    'Regards,',
    'Ancorh License Server',
  ].join('\n');

  const to = adminEmail || process.env.ADMIN_EMAIL || 'admin@revexl.com';
  await sendMail(to, subject, text);
}

module.exports = {
  sendExpiryWarning,
  sendLicenseCreated,
  sendLicenseRevoked,
  sendViolationAlert,
};
