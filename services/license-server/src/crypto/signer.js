const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { getPrivateKey, getPublicKey } = require('./keygen');
const logger = require('../services/logger');

function signLicense(license) {
  const privateKey = getPrivateKey();

  const payload = {
    licenseId: license.licenseId,
    product: license.product || 'ancorh',   // signed so a client rejects another product's key
    clientId: license.client?.clientId || license.client,
    clientName: license.client?.name || '',
    tier: license.tier,
    modules: license.modules,
    userLimit: license.userLimit,
    limits: license.limits || undefined,     // capacity caps for per-instance products (AegisMM)
    perpetual: license.perpetual,
    expiresAt: license.expiresAt ? license.expiresAt.toISOString() : null,
    issuedAt: license.issuedAt ? license.issuedAt.toISOString() : new Date().toISOString(),
  };

  return jwt.sign(payload, privateKey, {
    algorithm: 'RS256',
    issuer: 'ancorh-license-server',
    subject: license.licenseId,
  });
}

function verifyLicense(token) {
  const publicKey = getPublicKey();
  return jwt.verify(token, publicKey, {
    algorithms: ['RS256'],
    issuer: 'ancorh-license-server',
  });
}

function exportLicenseFile(license, outputPath) {
  const token = signLicense(license);
  const filePath = outputPath || path.join(
    __dirname,
    '..',
    '..',
    'exports',
    `${license.licenseId}.license`
  );

  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(filePath, token, 'utf8');
  logger.info(`License file exported: ${filePath}`);
  return filePath;
}

module.exports = { signLicense, verifyLicense, exportLicenseFile };
