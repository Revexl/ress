const License = require('../models/License');
const Heartbeat = require('../models/Heartbeat');
const AuditLog = require('../models/AuditLog');
const logger = require('../services/logger');

// Simple in-memory rate limiter per license key
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX = 100;

function checkRateLimit(key) {
  const now = Date.now();
  let entry = rateLimitMap.get(key);

  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW) {
    entry = { windowStart: now, count: 1 };
    rateLimitMap.set(key, entry);
    return true;
  }

  entry.count += 1;
  return entry.count <= RATE_LIMIT_MAX;
}

// Clean up rate limit entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitMap) {
    if (now - entry.windowStart > RATE_LIMIT_WINDOW * 2) {
      rateLimitMap.delete(key);
    }
  }
}, 5 * 60 * 1000);

async function validateKey(req, res) {
  try {
    const { key } = req.params;

    if (!key) {
      return res.status(400).json({ valid: false, reason: 'License key is required.' });
    }

    if (!checkRateLimit(key)) {
      return res.status(429).json({ valid: false, reason: 'Rate limit exceeded. Max 100 requests per minute.' });
    }

    // Check if the key is blacklisted (was regenerated)
    const blacklisted = await License.findOne({ previousKeys: key });
    if (blacklisted) {
      return res.json({
        valid: false,
        reason: 'This license key has been superseded. Please use the updated key.',
      });
    }

    const license = await License.findOne({ licenseKey: key }).populate('client');

    if (!license) {
      return res.json({ valid: false, reason: 'License key not found.' });
    }

    if (!license.isActive) {
      return res.json({ valid: false, reason: 'License is inactive.' });
    }

    if (license.revokedAt) {
      return res.json({ valid: false, reason: 'License has been revoked.' });
    }

    if (license.isExpired()) {
      return res.json({ valid: false, reason: 'License has expired.' });
    }

    // Valid - update last validated timestamp
    license.lastValidatedAt = new Date();
    await license.save();

    await AuditLog.create({
      license: license._id,
      client: license.client?._id,
      event: 'validated',
      details: { key },
      ipAddress: req.ip,
      instanceUrl: req.headers['x-instance-url'] || null,
    });

    // ── Instance tracking ────────────────────────────────
    const instanceFingerprint = req.headers['x-instance-fingerprint'] || null;
    const instanceHostname = req.headers['x-instance-hostname'] || null;

    if (instanceFingerprint) {
      const existingInstance = license.knownInstances?.find(i => i.fingerprint === instanceFingerprint);
      if (existingInstance) {
        existingInstance.lastSeen = new Date();
        existingInstance.ipAddress = req.ip;
        existingInstance.version = req.headers['x-instance-version'] || existingInstance.version;
      } else {
        // New instance detected
        const instanceCount = (license.knownInstances || []).filter(i => i.status !== 'blocked').length;
        const isOverLimit = license.allowedInstanceCount && instanceCount >= license.allowedInstanceCount;

        license.knownInstances = license.knownInstances || [];
        license.knownInstances.push({
          fingerprint: instanceFingerprint,
          hostname: instanceHostname,
          ipAddress: req.ip,
          version: req.headers['x-instance-version'] || '',
          status: isOverLimit ? 'suspicious' : 'authorized',
        });

        if (isOverLimit) {
          license.integrityAlerts = license.integrityAlerts || [];
          license.integrityAlerts.push({
            type: 'instance_limit',
            details: `New instance ${instanceHostname || instanceFingerprint} exceeds limit of ${license.allowedInstanceCount}. Total: ${instanceCount + 1}`,
            fingerprint: instanceFingerprint,
          });
          logger.warn(`[Validation] Instance limit exceeded for ${license.licenseId}: ${instanceCount + 1}/${license.allowedInstanceCount}`);
        }
      }
      await license.save();
    }

    // Include current public key so instances can auto-update
    let currentPublicKey = null;
    try {
      const { getPublicKey } = require('../crypto/keygen');
      currentPublicKey = getPublicKey();
    } catch { /* key not available */ }

    return res.json({
      valid: true,
      tier: license.tier,
      modules: license.modules,
      userLimit: license.userLimit,
      expiresAt: license.expiresAt,
      perpetual: license.perpetual,
      clientName: license.client?.name || null,
      allowedRegions: license.allowedRegions || [],
      whiteLabel: license.whiteLabel?.enabled ? {
        brandName: license.whiteLabel.brandName,
        brandLogo: license.whiteLabel.brandLogo,
      } : null,
      publicKey: currentPublicKey,
    });
  } catch (err) {
    logger.error(`Validate key error: ${err.message}`);
    return res.status(500).json({ valid: false, reason: 'Internal server error.' });
  }
}

async function receiveHeartbeat(req, res) {
  try {
    const { licenseKey, activeUsers, totalUsers, modulesInUse, version, uptime,
            instanceFingerprint, instanceHostname, instancePlatform,
            codeIntegrity, regionCompliance } = req.body;

    if (!licenseKey) {
      return res.status(400).json({ ok: false, error: 'licenseKey is required.' });
    }

    const license = await License.findOne({ licenseKey }).populate('client');

    if (!license) {
      return res.status(404).json({ ok: false, error: 'License not found.' });
    }

    // ── Instance Guard Processing ────────────────────────
    if (instanceFingerprint) {
      // Track instance
      const existing = (license.knownInstances || []).find(i => i.fingerprint === instanceFingerprint);
      if (existing) {
        existing.lastSeen = new Date();
        existing.ipAddress = req.ip;
        existing.version = version || existing.version;
      } else {
        license.knownInstances = license.knownInstances || [];
        const count = license.knownInstances.filter(i => i.status !== 'blocked').length;
        const overLimit = license.allowedInstanceCount && count >= license.allowedInstanceCount;
        license.knownInstances.push({
          fingerprint: instanceFingerprint,
          hostname: instanceHostname,
          ipAddress: req.ip,
          version: version || '',
          status: overLimit ? 'suspicious' : 'authorized',
        });
        if (overLimit) {
          license.integrityAlerts = license.integrityAlerts || [];
          license.integrityAlerts.push({ type: 'instance_limit', details: `New instance ${instanceHostname}: ${count + 1}/${license.allowedInstanceCount}`, fingerprint: instanceFingerprint });
          logger.warn(`[Guard] Instance limit exceeded: ${license.licenseId} (${count + 1}/${license.allowedInstanceCount})`);
        }
      }
    }

    // Code integrity alert
    if (codeIntegrity && !codeIntegrity.allFilesPresent) {
      license.integrityAlerts = license.integrityAlerts || [];
      license.integrityAlerts.push({ type: 'tamper', details: `Critical files missing. Hash: ${codeIntegrity.hash}`, fingerprint: instanceFingerprint });
      logger.warn(`[Guard] Code tamper detected: ${license.licenseId} — missing critical files`);
    }

    // Region violation alert
    if (regionCompliance && !regionCompliance.valid && (regionCompliance.violations || []).length > 0) {
      license.integrityAlerts = license.integrityAlerts || [];
      license.integrityAlerts.push({ type: 'region_violation', details: `Data in unauthorized regions: ${regionCompliance.violations.join(', ')}`, fingerprint: instanceFingerprint });
      logger.warn(`[Guard] Region violation: ${license.licenseId} — ${regionCompliance.violations.join(', ')}`);
    }

    const heartbeat = await Heartbeat.create({
      license: license._id,
      client: license.client?._id,
      instanceUrl: req.headers['x-instance-url'] || req.body.instanceUrl,
      activeUsers: activeUsers || 0,
      totalUsers: totalUsers || 0,
      modulesInUse: modulesInUse || [],
      version: version || '',
      uptime: uptime || 0,
      ipAddress: req.ip,
    });

    license.lastHeartbeatAt = new Date();
    await license.save();

    // Check user limit violation (log but don't block)
    if (activeUsers && activeUsers > license.userLimit) {
      logger.warn(
        `User limit violation: License ${license.licenseId} has ${activeUsers} active users (limit: ${license.userLimit})`
      );
      await AuditLog.create({
        license: license._id,
        client: license.client?._id,
        event: 'heartbeat',
        details: {
          violation: true,
          activeUsers,
          userLimit: license.userLimit,
          overage: activeUsers - license.userLimit,
        },
        ipAddress: req.ip,
      });
    }

    return res.json({ ok: true });
  } catch (err) {
    logger.error(`Heartbeat error: ${err.message}`);
    return res.status(500).json({ ok: false, error: 'Internal server error.' });
  }
}

module.exports = { validateKey, receiveHeartbeat };
