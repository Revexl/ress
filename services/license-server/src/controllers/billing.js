const Client = require('../models/Client');
const License = require('../models/License');
const AuditLog = require('../models/AuditLog');
const stripeService = require('../services/stripe');
const { sendExpiryWarning } = require('../services/notifications');
const logger = require('../services/logger');

/**
 * Map Stripe price IDs back to tier names.
 */
function tierFromPriceId(priceId) {
  const map = {
    [process.env.STRIPE_PRICE_STARTER_MONTHLY]: 'Starter',
    [process.env.STRIPE_PRICE_PRO_MONTHLY]: 'Professional',
    [process.env.STRIPE_PRICE_ENTERPRISE_MONTHLY]: 'Enterprise',
  };
  return map[priceId] || null;
}

/**
 * POST /api/webhooks/stripe
 * Stripe webhook handler. No auth required -- Stripe calls this directly.
 * Express must be configured to pass raw body for signature verification.
 */
async function handleWebhook(req, res) {
  const signature = req.headers['stripe-signature'];

  let event;
  try {
    event = stripeService.constructWebhookEvent(req.rawBody || req.body, signature);
  } catch (err) {
    logger.error(`Stripe webhook signature verification failed: ${err.message}`);
    return res.status(400).json({ error: `Webhook Error: ${err.message}` });
  }

  logger.info(`Stripe webhook received: ${event.type} (${event.id})`);

  try {
    switch (event.type) {
      case 'customer.subscription.created':
        await handleSubscriptionCreated(event.data.object);
        break;

      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object);
        break;

      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object);
        break;

      case 'invoice.paid':
        await handleInvoicePaid(event.data.object);
        break;

      case 'invoice.payment_failed':
        await handlePaymentFailed(event.data.object);
        break;

      case 'customer.subscription.trial_will_end':
        await handleTrialWillEnd(event.data.object);
        break;

      default:
        logger.info(`Unhandled Stripe event type: ${event.type}`);
    }
  } catch (err) {
    logger.error(`Error processing Stripe event ${event.type}: ${err.message}`);
    // Return 200 so Stripe doesn't retry indefinitely for processing errors
    return res.status(200).json({ received: true, error: err.message });
  }

  return res.status(200).json({ received: true });
}

/**
 * customer.subscription.created
 * Create or activate a License when a new Stripe subscription starts.
 */
async function handleSubscriptionCreated(subscription) {
  const customerId = subscription.customer;
  const client = await Client.findOne({ stripeCustomerId: customerId });

  if (!client) {
    logger.warn(`Stripe subscription.created: No client found for customer ${customerId}`);
    return;
  }

  const priceId = subscription.items?.data?.[0]?.price?.id;
  const tier = tierFromPriceId(priceId) || 'Starter';

  // Check if a license already exists for this subscription
  const existing = await License.findOne({ stripeSubscriptionId: subscription.id });
  if (existing) {
    logger.info(`License already exists for subscription ${subscription.id}`);
    existing.isActive = true;
    existing.revokedAt = null;
    existing.revokeReason = null;
    await existing.save();
    return;
  }

  const licenseKey = License.generateKey(tier);
  const modules = License.modulesForTier(tier);

  const tierUserLimits = { Free: 5, Starter: 25, Professional: 100, Enterprise: 500 };

  // Set expiry to current period end
  const expiresAt = subscription.current_period_end
    ? new Date(subscription.current_period_end * 1000)
    : null;

  const license = new License({
    licenseKey,
    client: client._id,
    tier,
    modules,
    userLimit: tierUserLimits[tier] || 25,
    perpetual: false,
    expiresAt,
    deploymentType: client.deploymentType,
    stripeSubscriptionId: subscription.id,
  });

  await license.save();

  await AuditLog.create({
    license: license._id,
    client: client._id,
    event: 'created',
    details: { tier, source: 'stripe_webhook', subscriptionId: subscription.id },
  });

  logger.info(`License ${license.licenseId} created via Stripe subscription ${subscription.id}`);
}

/**
 * customer.subscription.updated
 * Update License tier/modules when subscription changes.
 */
async function handleSubscriptionUpdated(subscription) {
  const license = await License.findOne({ stripeSubscriptionId: subscription.id });

  if (!license) {
    logger.warn(`Stripe subscription.updated: No license found for subscription ${subscription.id}`);
    return;
  }

  const priceId = subscription.items?.data?.[0]?.price?.id;
  const newTier = tierFromPriceId(priceId);

  if (newTier && newTier !== license.tier) {
    const oldTier = license.tier;
    license.tier = newTier;
    license.modules = License.modulesForTier(newTier);

    const tierUserLimits = { Free: 5, Starter: 25, Professional: 100, Enterprise: 500 };
    license.userLimit = tierUserLimits[newTier] || license.userLimit;

    const tiers = ['Free', 'Starter', 'Professional', 'Enterprise'];
    const event = tiers.indexOf(newTier) > tiers.indexOf(oldTier) ? 'upgraded' : 'downgraded';

    await AuditLog.create({
      license: license._id,
      client: license.client,
      event,
      details: { from: oldTier, to: newTier, source: 'stripe_webhook' },
    });

    logger.info(`License ${license.licenseId} ${event} from ${oldTier} to ${newTier}`);
  }

  // Update expiry to current period end
  if (subscription.current_period_end) {
    license.expiresAt = new Date(subscription.current_period_end * 1000);
  }

  // Handle cancellation
  if (subscription.cancel_at_period_end) {
    logger.info(`License ${license.licenseId} will cancel at period end`);
  }

  await license.save();
}

/**
 * customer.subscription.deleted
 * Revoke License when subscription is fully cancelled.
 */
async function handleSubscriptionDeleted(subscription) {
  const license = await License.findOne({ stripeSubscriptionId: subscription.id });

  if (!license) {
    logger.warn(`Stripe subscription.deleted: No license found for subscription ${subscription.id}`);
    return;
  }

  license.isActive = false;
  license.revokedAt = new Date();
  license.revokeReason = 'Stripe subscription cancelled';
  await license.save();

  await AuditLog.create({
    license: license._id,
    client: license.client,
    event: 'revoked',
    details: { reason: 'Stripe subscription cancelled', subscriptionId: subscription.id },
  });

  logger.info(`License ${license.licenseId} revoked due to subscription cancellation`);
}

/**
 * invoice.paid
 * Update Client paymentStatus to 'active' when invoice is paid.
 */
async function handleInvoicePaid(invoice) {
  const customerId = invoice.customer;
  const client = await Client.findOne({ stripeCustomerId: customerId });

  if (!client) {
    logger.warn(`Stripe invoice.paid: No client found for customer ${customerId}`);
    return;
  }

  client.paymentStatus = 'active';
  await client.save();

  // Also extend any associated license expiry
  const subscriptionId = invoice.subscription;
  if (subscriptionId) {
    const license = await License.findOne({ stripeSubscriptionId: subscriptionId });
    if (license && invoice.lines?.data?.[0]?.period?.end) {
      license.expiresAt = new Date(invoice.lines.data[0].period.end * 1000);
      await license.save();
    }
  }

  logger.info(`Client ${client.clientId} payment status set to active (invoice ${invoice.id})`);
}

/**
 * invoice.payment_failed
 * Set Client paymentStatus to 'overdue' and start grace period.
 */
async function handlePaymentFailed(invoice) {
  const customerId = invoice.customer;
  const client = await Client.findOne({ stripeCustomerId: customerId });

  if (!client) {
    logger.warn(`Stripe invoice.payment_failed: No client found for customer ${customerId}`);
    return;
  }

  client.paymentStatus = 'overdue';
  await client.save();

  // Don't immediately revoke -- give a grace period.
  // The license stays active but client is marked overdue.
  // The scheduler can handle revocation after grace period expires.

  logger.warn(`Client ${client.clientId} payment failed (invoice ${invoice.id}). Status set to overdue.`);
}

/**
 * customer.subscription.trial_will_end
 * Send a reminder email that the trial is ending soon.
 */
async function handleTrialWillEnd(subscription) {
  const customerId = subscription.customer;
  const client = await Client.findOne({ stripeCustomerId: customerId });

  if (!client) {
    logger.warn(`Stripe trial_will_end: No client found for customer ${customerId}`);
    return;
  }

  const license = await License.findOne({ stripeSubscriptionId: subscription.id });
  const daysRemaining = subscription.trial_end
    ? Math.ceil((subscription.trial_end * 1000 - Date.now()) / (1000 * 60 * 60 * 24))
    : 3;

  if (license) {
    await sendExpiryWarning(client, license, daysRemaining);
  }

  logger.info(`Trial ending soon reminder sent to client ${client.clientId}`);
}

/**
 * GET /api/billing/checkout
 * Create a Stripe Checkout session for the authenticated client.
 */
async function createCheckout(req, res) {
  try {
    const { clientId, tier } = req.query;

    if (!clientId || !tier) {
      return res.status(400).json({ error: 'clientId and tier are required.' });
    }

    const client = await Client.findById(clientId);
    if (!client) {
      return res.status(404).json({ error: 'Client not found.' });
    }

    // Ensure client has a Stripe customer ID
    if (!client.stripeCustomerId) {
      const customer = await stripeService.createCustomer(client);
      client.stripeCustomerId = customer.id;
      await client.save();
    }

    const priceId = stripeService.getPriceIdForTier(tier);
    if (!priceId) {
      return res.status(400).json({ error: `No Stripe price configured for tier: ${tier}` });
    }

    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const session = await stripeService.createCheckoutSession(
      client.stripeCustomerId,
      priceId,
      `${baseUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      `${baseUrl}/billing/cancel`
    );

    return res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    logger.error(`Create checkout error: ${err.message}`);
    return res.status(500).json({ error: 'Failed to create checkout session.' });
  }
}

/**
 * GET /api/billing/portal
 * Create a Stripe Customer Portal session.
 */
async function createPortal(req, res) {
  try {
    const { clientId } = req.query;

    if (!clientId) {
      return res.status(400).json({ error: 'clientId is required.' });
    }

    const client = await Client.findById(clientId);
    if (!client) {
      return res.status(404).json({ error: 'Client not found.' });
    }

    if (!client.stripeCustomerId) {
      return res.status(400).json({ error: 'Client has no Stripe customer. Create a subscription first.' });
    }

    const returnUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const session = await stripeService.createPortalSession(client.stripeCustomerId, returnUrl);

    return res.json({ url: session.url });
  } catch (err) {
    logger.error(`Create portal error: ${err.message}`);
    return res.status(500).json({ error: 'Failed to create billing portal session.' });
  }
}

module.exports = {
  handleWebhook,
  createCheckout,
  createPortal,
};
