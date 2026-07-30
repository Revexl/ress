const NodeRSA = require('node-rsa');
const fs = require('fs');
const path = require('path');
const logger = require('../services/logger');

const KEYS_DIR = path.join(__dirname, 'keys');
const PRIVATE_KEY_PATH = path.join(KEYS_DIR, 'private.pem');
const PUBLIC_KEY_PATH = path.join(KEYS_DIR, 'public.pem');

function generateKeyPair() {
  logger.info('Generating RSA-2048 key pair...');
  const key = new NodeRSA({ b: 2048 });
  key.setOptions({ encryptionScheme: 'pkcs1' });

  const privatePem = key.exportKey('pkcs8-private-pem');
  const publicPem = key.exportKey('pkcs8-public-pem');

  if (!fs.existsSync(KEYS_DIR)) {
    fs.mkdirSync(KEYS_DIR, { recursive: true });
  }

  fs.writeFileSync(PRIVATE_KEY_PATH, privatePem, 'utf8');
  fs.writeFileSync(PUBLIC_KEY_PATH, publicPem, 'utf8');

  logger.info('RSA key pair generated and saved.');
  return { privatePem, publicPem };
}

function getPrivateKey() {
  return fs.readFileSync(PRIVATE_KEY_PATH, 'utf8');
}

function getPublicKey() {
  return fs.readFileSync(PUBLIC_KEY_PATH, 'utf8');
}

function ensureKeys() {
  if (!fs.existsSync(PRIVATE_KEY_PATH) || !fs.existsSync(PUBLIC_KEY_PATH)) {
    generateKeyPair();
  } else {
    logger.info('RSA keys already exist, skipping generation.');
  }
}

module.exports = { generateKeyPair, getPrivateKey, getPublicKey, ensureKeys };
