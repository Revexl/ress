const License = require('../models/License');
const Client = require('../models/Client');
const AuditLog = require('../models/AuditLog');
const catalog = require('../products/catalog');
const { signLicense } = require('../crypto/signer');
const { sendLicenseCreated, sendLicenseRevoked } = require('../services/notifications');
const logger = require('../services/logger');
const { getBus, EVENTS } = require('@ress/events');

async function createLicense(req, res) {
  try {
    const { clientId, product, tier, userLimit, limits, perpetual, expiresAt, deploymentType,
            instanceUrl, addons, whiteLabel, allowedRegions, allowedInstanceCount } = req.body;

    if (!clientId || !tier) {
      return res.status(400).json({ error: 'clientId and tier are required.' });
    }

    // Multi-product: default to Ancorh so existing callers are unaffected; validate the
    // (product, tier) pair against the shared catalog.
    const prod = product || catalog.DEFAULT_PRODUCT;
    if (!catalog.isKnownProduct(prod)) {
      return res.status(400).json({ error: `Unknown product '${prod}'.` });
    }
    if (!catalog.getTier(prod, tier)) {
      return res.status(400).json({ error: `Tier '${tier}' is not defined for product '${prod}'.` });
    }

    const client = await Client.findById(clientId);
    if (!client) {
      return res.status(404).json({ error: 'Client not found.' });
    }

    const licenseKey = License.generateKey(tier, prod);
    const modules = License.modulesForTier(tier, prod);
    // Capacity caps: explicit request wins, else the tier's catalog defaults (AegisMM etc.).
    const tierLimits = { ...License.limitsForTier(tier, prod), ...(limits || {}) };

    const license = new License({
      licenseKey,
      client: client._id,
      product: prod,
      tier,
      modules,
      limits: tierLimits,
      addons: addons || [],
      userLimit: userLimit || 10,
      perpetual: perpetual || false,
      expiresAt: perpetual ? null : expiresAt || null,
      deploymentType: deploymentType || client.deploymentType,
      instanceUrl,
      whiteLabel: whiteLabel || undefined,
      allowedRegions: allowedRegions || [],
      allowedInstanceCount: allowedInstanceCount || 1,
    });

    await license.save();

    await AuditLog.create({
      license: license._id,
      client: client._id,
      event: 'created',
      details: { tier, licenseKey, userLimit: license.userLimit },
      ipAddress: req.ip,
    });

    await sendLicenseCreated(client, license);

    logger.info(`License created: ${license.licenseId} for client ${client.clientId}`);

    // P1: emit onto the RESS event bus so RTP (P4) can auto-enroll users
    // in the training tracks this license unlocks. No consumer wired yet;
    // fire-and-forget so a subscriber crash never blocks license issuance.
    getBus().publish(EVENTS.LICENSE_ISSUED, {
      licenseId:   String(license._id),
      licenseKey:  license.licenseKey,
      clientId:    String(client._id),
      product:     license.product,
      tier:        license.tier,
      modules:     license.modules,
      userLimit:   license.userLimit,
      expiresAt:   license.expiresAt,
      perpetual:   license.perpetual,
    }, { source: 'els' }).catch(err => logger.warn(`bus publish failed: ${err.message}`));

    const populated = await License.findById(license._id).populate('client').lean();
    return res.status(201).json(populated);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'License key collision. Please retry.' });
    }
    logger.error(`Create license error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function getLicenses(req, res) {
  try {
    const { tier, isActive, clientId, page = 1, limit = 50 } = req.query;

    const filter = {};
    if (tier) filter.tier = tier;
    if (isActive !== undefined) filter.isActive = isActive === 'true';
    if (clientId) filter.client = clientId;

    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

    const [licenses, total] = await Promise.all([
      License.find(filter)
        .populate('client', 'clientId name company')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit, 10))
        .lean(),
      License.countDocuments(filter),
    ]);

    return res.json({ licenses, total, page: parseInt(page, 10), limit: parseInt(limit, 10) });
  } catch (err) {
    logger.error(`Get licenses error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function getLicenseById(req, res) {
  try {
    const license = await License.findById(req.params.id)
      .populate('client')
      .lean();

    if (!license) {
      return res.status(404).json({ error: 'License not found.' });
    }

    const recentAudit = await AuditLog.find({ license: license._id })
      .sort({ timestamp: -1 })
      .limit(20)
      .lean();

    return res.json({ ...license, auditLogs: recentAudit });
  } catch (err) {
    logger.error(`Get license error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function updateLicense(req, res) {
  try {
    const { tier, modules, userLimit, expiresAt, perpetual, addons, instanceUrl, deploymentType } = req.body;

    const license = await License.findById(req.params.id);
    if (!license) {
      return res.status(404).json({ error: 'License not found.' });
    }

    const oldTier = license.tier;

    if (tier && tier !== oldTier) {
      license.tier = tier;
      license.modules = License.modulesForTier(tier, license.product);
      license.limits = License.limitsForTier(tier, license.product);
      // Upgrade vs downgrade ordered by the product's own tier ladder (not Ancorh's).
      const ladder = Object.keys(catalog.getProduct(license.product).tiers);
      const event = ladder.indexOf(tier) > ladder.indexOf(oldTier) ? 'upgraded' : 'downgraded';

      await AuditLog.create({
        license: license._id,
        client: license.client,
        event,
        details: { from: oldTier, to: tier },
        ipAddress: req.ip,
      });
    }

    if (modules) license.modules = modules;
    if (userLimit !== undefined) license.userLimit = userLimit;
    if (expiresAt !== undefined) license.expiresAt = expiresAt;
    if (perpetual !== undefined) license.perpetual = perpetual;
    if (addons) license.addons = addons;
    if (instanceUrl !== undefined) license.instanceUrl = instanceUrl;
    if (deploymentType) license.deploymentType = deploymentType;

    await license.save();

    logger.info(`License updated: ${license.licenseId}`);
    const populated = await License.findById(license._id).populate('client').lean();
    return res.json(populated);
  } catch (err) {
    logger.error(`Update license error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function regenerateKey(req, res) {
  try {
    const license = await License.findById(req.params.id);
    if (!license) {
      return res.status(404).json({ error: 'License not found.' });
    }

    const oldKey = license.licenseKey;
    license.previousKeys.push(oldKey);
    license.licenseKey = License.generateKey(license.tier, license.product);
    license.version += 1;
    await license.save();

    await AuditLog.create({
      license: license._id,
      client: license.client,
      event: 'regenerated',
      details: { oldKey, newKey: license.licenseKey, version: license.version },
      ipAddress: req.ip,
    });

    logger.info(`License key regenerated: ${license.licenseId} (v${license.version})`);
    return res.json({ message: 'Key regenerated.', licenseKey: license.licenseKey, version: license.version });
  } catch (err) {
    logger.error(`Regenerate key error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function revokeLicense(req, res) {
  try {
    const { reason } = req.body;

    const license = await License.findById(req.params.id).populate('client');
    if (!license) {
      return res.status(404).json({ error: 'License not found.' });
    }

    license.revokedAt = new Date();
    license.revokeReason = reason || 'No reason provided';
    license.isActive = false;
    await license.save();

    await AuditLog.create({
      license: license._id,
      client: license.client._id,
      event: 'revoked',
      details: { reason: license.revokeReason },
      ipAddress: req.ip,
    });

    await sendLicenseRevoked(license.client, license);

    logger.info(`License revoked: ${license.licenseId}`);

    // P1: emit revoked event so downstream consumers (RTP later) can
    // withdraw enrollments or mark them as ended.
    getBus().publish(EVENTS.LICENSE_REVOKED, {
      licenseId: String(license._id),
      clientId:  String(license.client._id),
      product:   license.product,
      reason:    license.revokeReason,
    }, { source: 'els' }).catch(err => logger.warn(`bus publish failed: ${err.message}`));

    return res.json({ message: 'License revoked.', license });
  } catch (err) {
    logger.error(`Revoke license error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function reactivateLicense(req, res) {
  try {
    const license = await License.findById(req.params.id);
    if (!license) {
      return res.status(404).json({ error: 'License not found.' });
    }

    license.revokedAt = null;
    license.revokeReason = null;
    license.isActive = true;
    await license.save();

    await AuditLog.create({
      license: license._id,
      client: license.client,
      event: 'reactivated',
      details: {},
      ipAddress: req.ip,
    });

    logger.info(`License reactivated: ${license.licenseId}`);
    return res.json({ message: 'License reactivated.', license });
  } catch (err) {
    logger.error(`Reactivate license error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function exportOffline(req, res) {
  try {
    const license = await License.findById(req.params.id).populate('client');
    if (!license) {
      return res.status(404).json({ error: 'License not found.' });
    }

    const token = signLicense(license);

    logger.info(`Offline license exported: ${license.licenseId}`);
    return res.json({ licenseToken: token, licenseId: license.licenseId });
  } catch (err) {
    logger.error(`Export offline error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function getLicenseHistory(req, res) {
  try {
    const { page = 1, limit = 50 } = req.query;
    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

    const [logs, total] = await Promise.all([
      AuditLog.find({ license: req.params.id })
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(parseInt(limit, 10))
        .lean(),
      AuditLog.countDocuments({ license: req.params.id }),
    ]);

    return res.json({ logs, total, page: parseInt(page, 10), limit: parseInt(limit, 10) });
  } catch (err) {
    logger.error(`Get license history error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

module.exports = {
  createLicense,
  getLicenses,
  getLicenseById,
  updateLicense,
  regenerateKey,
  revokeLicense,
  reactivateLicense,
  exportOffline,
  getLicenseHistory,
};
