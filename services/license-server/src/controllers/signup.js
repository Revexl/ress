const bcrypt = require('bcryptjs');
const Client = require('../models/Client');
const License = require('../models/License');
const AuditLog = require('../models/AuditLog');
const stripeService = require('../services/stripe');
const { sendLicenseCreated } = require('../services/notifications');
const logger = require('../services/logger');

/**
 * POST /api/signup
 * Self-service registration: create client, generate trial license.
 */
async function signup(req, res) {
  try {
    const { companyName, contactName, email, password, industry, companySize, tier } = req.body;

    if (!companyName || !contactName || !email || !password) {
      return res.status(400).json({
        error: 'companyName, contactName, email, and password are required.',
      });
    }

    // Check email uniqueness
    const existingClient = await Client.findOne({ contactEmail: email.toLowerCase() });
    if (existingClient) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    // Create Client record with trial status
    const client = new Client({
      name: contactName,
      company: companyName,
      contactEmail: email,
      deploymentType: 'saas',
      paymentStatus: 'trial',
      notes: [
        industry ? `Industry: ${industry}` : '',
        companySize ? `Company Size: ${companySize}` : '',
        `Self-service signup`,
      ].filter(Boolean).join(' | '),
    });

    await client.save();

    // Generate trial license (14-day expiry)
    const selectedTier = tier && ['Free', 'Starter', 'Professional', 'Enterprise'].includes(tier)
      ? tier
      : 'Starter';

    const trialExpiry = new Date();
    trialExpiry.setDate(trialExpiry.getDate() + 14);

    const licenseKey = License.generateKey(selectedTier);
    const modules = License.modulesForTier(selectedTier);

    const tierUserLimits = { Free: 5, Starter: 25, Professional: 100, Enterprise: 500 };

    const license = new License({
      licenseKey,
      client: client._id,
      tier: selectedTier,
      modules,
      userLimit: tierUserLimits[selectedTier] || 25,
      perpetual: false,
      expiresAt: trialExpiry,
      deploymentType: 'saas',
    });

    await license.save();

    await AuditLog.create({
      license: license._id,
      client: client._id,
      event: 'created',
      details: { tier: selectedTier, source: 'self_service_signup', trial: true },
      ipAddress: req.ip,
    });

    // Send welcome email with license key
    await sendLicenseCreated(client, license);

    logger.info(`Self-service signup: ${client.clientId} (${companyName}) - Trial ${selectedTier}`);

    // Return client and license info
    // In production, this would also call Ancorh SaaS API to create Tenant + User.
    // For now, return instructions for manual provisioning.
    return res.status(201).json({
      clientId: client._id,
      clientCode: client.clientId,
      licenseKey: license.licenseKey,
      licenseId: license.licenseId,
      tier: selectedTier,
      trialExpiresAt: trialExpiry.toISOString(),
      loginUrl: process.env.SAAS_LOGIN_URL || 'https://app.ancorh.com/login',
      message: 'Account created successfully. Your 14-day trial has started.',
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Duplicate record. Please try again.' });
    }
    logger.error(`Signup error: ${err.message}`);
    return res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
}

/**
 * POST /api/signup/upgrade
 * Upgrade a trial to a paid subscription via Stripe.
 */
async function upgradeTrial(req, res) {
  try {
    const { clientId, stripePaymentMethodId } = req.body;

    if (!clientId || !stripePaymentMethodId) {
      return res.status(400).json({
        error: 'clientId and stripePaymentMethodId are required.',
      });
    }

    const client = await Client.findById(clientId);
    if (!client) {
      return res.status(404).json({ error: 'Client not found.' });
    }

    // Find the trial license
    const license = await License.findOne({ client: client._id, isActive: true })
      .sort({ createdAt: -1 });

    if (!license) {
      return res.status(404).json({ error: 'No active license found for this client.' });
    }

    // Create Stripe Customer if needed
    if (!client.stripeCustomerId) {
      const customer = await stripeService.createCustomer(client);
      client.stripeCustomerId = customer.id;
    }

    // Attach payment method to customer
    const s = stripeService.getStripe();
    if (s) {
      await s.paymentMethods.attach(stripePaymentMethodId, {
        customer: client.stripeCustomerId,
      });
      await s.customers.update(client.stripeCustomerId, {
        invoice_settings: { default_payment_method: stripePaymentMethodId },
      });
    }

    // Create Stripe Subscription
    const priceId = stripeService.getPriceIdForTier(license.tier);
    if (!priceId) {
      return res.status(400).json({ error: `No Stripe price configured for tier: ${license.tier}` });
    }

    const subscription = await stripeService.createSubscription(client.stripeCustomerId, priceId);

    // Update license: remove trial expiry, set to 1-year
    const oneYear = new Date();
    oneYear.setFullYear(oneYear.getFullYear() + 1);

    license.expiresAt = oneYear;
    license.stripeSubscriptionId = subscription.id;
    await license.save();

    // Update client payment status
    client.paymentStatus = 'active';
    client.contractStartDate = new Date();
    client.contractEndDate = oneYear;
    await client.save();

    await AuditLog.create({
      license: license._id,
      client: client._id,
      event: 'activated',
      details: {
        source: 'trial_upgrade',
        subscriptionId: subscription.id,
        previousExpiry: 'trial',
        newExpiry: oneYear.toISOString(),
      },
      ipAddress: req.ip,
    });

    logger.info(`Trial upgraded: ${client.clientId} - Subscription ${subscription.id}`);

    return res.json({
      message: 'Trial upgraded to paid subscription.',
      subscriptionId: subscription.id,
      licenseKey: license.licenseKey,
      expiresAt: oneYear.toISOString(),
    });
  } catch (err) {
    logger.error(`Upgrade trial error: ${err.message}`);
    return res.status(500).json({ error: 'Failed to upgrade trial.' });
  }
}

/**
 * PUT /api/self-service/:clientId/plan
 * Change subscription plan (upgrade/downgrade).
 */
async function changePlan(req, res) {
  try {
    const { clientId } = req.params;
    const { newTier } = req.body;

    if (!newTier || !['Free', 'Starter', 'Professional', 'Enterprise'].includes(newTier)) {
      return res.status(400).json({ error: 'Valid newTier is required (Free, Starter, Professional, Enterprise).' });
    }

    const client = await Client.findById(clientId);
    if (!client) {
      return res.status(404).json({ error: 'Client not found.' });
    }

    const license = await License.findOne({ client: client._id, isActive: true })
      .sort({ createdAt: -1 });

    if (!license) {
      return res.status(404).json({ error: 'No active license found.' });
    }

    if (license.tier === newTier) {
      return res.status(400).json({ error: `Already on the ${newTier} plan.` });
    }

    // Update Stripe Subscription if exists
    if (license.stripeSubscriptionId) {
      const newPriceId = stripeService.getPriceIdForTier(newTier);
      if (newPriceId) {
        await stripeService.updateSubscription(license.stripeSubscriptionId, newPriceId);
      }
    }

    const oldTier = license.tier;

    // Regenerate license key with new tier modules
    license.previousKeys.push(license.licenseKey);
    license.licenseKey = License.generateKey(newTier);
    license.tier = newTier;
    license.modules = License.modulesForTier(newTier);
    license.version += 1;

    const tierUserLimits = { Free: 5, Starter: 25, Professional: 100, Enterprise: 500 };
    license.userLimit = tierUserLimits[newTier] || license.userLimit;

    await license.save();

    const tiers = ['Free', 'Starter', 'Professional', 'Enterprise'];
    const event = tiers.indexOf(newTier) > tiers.indexOf(oldTier) ? 'upgraded' : 'downgraded';

    await AuditLog.create({
      license: license._id,
      client: client._id,
      event,
      details: { from: oldTier, to: newTier, source: 'self_service' },
      ipAddress: req.ip,
    });

    logger.info(`Plan changed: ${client.clientId} ${oldTier} -> ${newTier}`);

    return res.json({
      message: `Plan changed from ${oldTier} to ${newTier}.`,
      licenseKey: license.licenseKey,
      tier: newTier,
      modules: license.modules.filter((m) => m.enabled).length,
      userLimit: license.userLimit,
    });
  } catch (err) {
    logger.error(`Change plan error: ${err.message}`);
    return res.status(500).json({ error: 'Failed to change plan.' });
  }
}

/**
 * POST /api/self-service/:clientId/addon
 * Add an addon module to the client's license.
 */
async function addAddon(req, res) {
  try {
    const { clientId } = req.params;
    const { addon } = req.body;

    if (!addon) {
      return res.status(400).json({ error: 'addon is required.' });
    }

    const client = await Client.findById(clientId);
    if (!client) {
      return res.status(404).json({ error: 'Client not found.' });
    }

    const license = await License.findOne({ client: client._id, isActive: true })
      .sort({ createdAt: -1 });

    if (!license) {
      return res.status(404).json({ error: 'No active license found.' });
    }

    // Add Stripe subscription item if addon has a price
    if (license.stripeSubscriptionId) {
      const addonPriceId = process.env[`STRIPE_PRICE_ADDON_${addon.toUpperCase()}`];
      if (addonPriceId) {
        await stripeService.addSubscriptionItem(license.stripeSubscriptionId, addonPriceId);
      }
    }

    // Add addon module to license
    const existingModule = license.modules.find((m) => m.key === addon);
    if (existingModule) {
      existingModule.enabled = true;
    } else {
      license.modules.push({ key: addon, enabled: true });
    }

    // Also track in addons array
    if (!license.addons.includes(addon)) {
      license.addons.push(addon);
    }

    await license.save();

    await AuditLog.create({
      license: license._id,
      client: client._id,
      event: 'module_added',
      details: { addon, source: 'self_service' },
      ipAddress: req.ip,
    });

    logger.info(`Addon added: ${addon} for client ${client.clientId}`);

    return res.json({
      message: `Addon "${addon}" has been added to your license.`,
      licenseKey: license.licenseKey,
      modules: license.modules.filter((m) => m.enabled).length,
      addons: license.addons,
    });
  } catch (err) {
    logger.error(`Add addon error: ${err.message}`);
    return res.status(500).json({ error: 'Failed to add addon.' });
  }
}

/**
 * POST /api/self-service/:clientId/cancel
 * Cancel subscription at end of period.
 */
async function cancelSubscription(req, res) {
  try {
    const { clientId } = req.params;
    const { reason, feedback } = req.body;

    const client = await Client.findById(clientId);
    if (!client) {
      return res.status(404).json({ error: 'Client not found.' });
    }

    const license = await License.findOne({ client: client._id, isActive: true })
      .sort({ createdAt: -1 });

    if (!license) {
      return res.status(404).json({ error: 'No active license found.' });
    }

    // Cancel Stripe Subscription at period end
    if (license.stripeSubscriptionId) {
      await stripeService.cancelSubscription(license.stripeSubscriptionId);
    }

    // Log cancellation with reason
    await AuditLog.create({
      license: license._id,
      client: client._id,
      event: 'suspended',
      details: {
        reason: reason || 'Customer requested cancellation',
        feedback: feedback || '',
        source: 'self_service',
        cancelledAt: new Date().toISOString(),
        effectiveEnd: license.expiresAt ? license.expiresAt.toISOString() : 'immediate',
      },
      ipAddress: req.ip,
    });

    // Update client status
    client.paymentStatus = 'cancelled';
    await client.save();

    // Send confirmation email
    const { sendMail } = require('../services/notifications');
    // Use the existing notification system to log/email
    logger.info(`Subscription cancelled: ${client.clientId}. Reason: ${reason || 'Not specified'}`);

    return res.json({
      message: 'Your subscription has been scheduled for cancellation at the end of the current billing period.',
      effectiveEnd: license.expiresAt ? license.expiresAt.toISOString() : null,
      reason: reason || 'Not specified',
    });
  } catch (err) {
    logger.error(`Cancel subscription error: ${err.message}`);
    return res.status(500).json({ error: 'Failed to cancel subscription.' });
  }
}

module.exports = {
  signup,
  upgradeTrial,
  changePlan,
  addAddon,
  cancelSubscription,
};
