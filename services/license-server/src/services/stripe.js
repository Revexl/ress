const logger = require('./logger');

let stripe = null;

/**
 * Initialize Stripe SDK with secret key from environment.
 * Call once at server startup.
 */
function initStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    logger.warn('STRIPE_SECRET_KEY not set. Stripe billing features are disabled.');
    return null;
  }
  stripe = require('stripe')(secretKey);
  logger.info('Stripe SDK initialized.');
  return stripe;
}

/**
 * Get the Stripe instance (initializes lazily if needed).
 */
function getStripe() {
  if (!stripe) {
    initStripe();
  }
  return stripe;
}

/**
 * Create a Stripe Customer from a Client record.
 * @param {Object} client - Client mongoose document
 * @returns {Object} Stripe Customer object
 */
async function createCustomer(client) {
  const s = getStripe();
  if (!s) throw new Error('Stripe is not configured.');

  const customer = await s.customers.create({
    name: client.company,
    email: client.contactEmail,
    phone: client.contactPhone || undefined,
    metadata: {
      clientId: client.clientId,
      mongoId: client._id.toString(),
      deploymentType: client.deploymentType,
      region: client.region || '',
    },
  });

  logger.info(`Stripe customer created: ${customer.id} for client ${client.clientId}`);
  return customer;
}

/**
 * Create a Stripe Subscription.
 * @param {string} customerId - Stripe customer ID
 * @param {string} priceId - Stripe price ID
 * @param {number} [trialDays=0] - Trial period in days
 * @returns {Object} Stripe Subscription object
 */
async function createSubscription(customerId, priceId, trialDays = 0) {
  const s = getStripe();
  if (!s) throw new Error('Stripe is not configured.');

  const params = {
    customer: customerId,
    items: [{ price: priceId }],
    payment_behavior: 'default_incomplete',
    expand: ['latest_invoice.payment_intent'],
  };

  if (trialDays > 0) {
    params.trial_period_days = trialDays;
  }

  const subscription = await s.subscriptions.create(params);
  logger.info(`Stripe subscription created: ${subscription.id} for customer ${customerId}`);
  return subscription;
}

/**
 * Update an existing Stripe Subscription to a new price (upgrade/downgrade).
 * @param {string} subscriptionId - Stripe subscription ID
 * @param {string} newPriceId - New Stripe price ID
 * @returns {Object} Updated Stripe Subscription
 */
async function updateSubscription(subscriptionId, newPriceId) {
  const s = getStripe();
  if (!s) throw new Error('Stripe is not configured.');

  const subscription = await s.subscriptions.retrieve(subscriptionId);
  const itemId = subscription.items.data[0]?.id;

  if (!itemId) {
    throw new Error('No subscription item found to update.');
  }

  const updated = await s.subscriptions.update(subscriptionId, {
    items: [{ id: itemId, price: newPriceId }],
    proration_behavior: 'create_prorations',
  });

  logger.info(`Stripe subscription updated: ${subscriptionId} to price ${newPriceId}`);
  return updated;
}

/**
 * Cancel a Stripe Subscription at the end of the current billing period.
 * @param {string} subscriptionId - Stripe subscription ID
 * @returns {Object} Updated Stripe Subscription
 */
async function cancelSubscription(subscriptionId) {
  const s = getStripe();
  if (!s) throw new Error('Stripe is not configured.');

  const subscription = await s.subscriptions.update(subscriptionId, {
    cancel_at_period_end: true,
  });

  logger.info(`Stripe subscription scheduled for cancellation: ${subscriptionId}`);
  return subscription;
}

/**
 * List invoices for a Stripe customer.
 * @param {string} customerId - Stripe customer ID
 * @param {number} [limit=10] - Max invoices to return
 * @returns {Array} Array of Stripe Invoice objects
 */
async function getInvoices(customerId, limit = 10) {
  const s = getStripe();
  if (!s) throw new Error('Stripe is not configured.');

  const invoices = await s.invoices.list({
    customer: customerId,
    limit,
  });

  return invoices.data;
}

/**
 * Create a Stripe Checkout Session for self-service subscription.
 * @param {string} customerId - Stripe customer ID
 * @param {string} priceId - Stripe price ID
 * @param {string} successUrl - Redirect URL on success
 * @param {string} cancelUrl - Redirect URL on cancel
 * @returns {Object} Stripe Checkout Session
 */
async function createCheckoutSession(customerId, priceId, successUrl, cancelUrl) {
  const s = getStripe();
  if (!s) throw new Error('Stripe is not configured.');

  const session = await s.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: successUrl,
    cancel_url: cancelUrl,
  });

  logger.info(`Stripe checkout session created: ${session.id}`);
  return session;
}

/**
 * Create a Stripe Customer Portal session for managing billing.
 * @param {string} customerId - Stripe customer ID
 * @param {string} returnUrl - URL to return to after portal
 * @returns {Object} Stripe Portal Session
 */
async function createPortalSession(customerId, returnUrl) {
  const s = getStripe();
  if (!s) throw new Error('Stripe is not configured.');

  const session = await s.billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl,
  });

  logger.info(`Stripe portal session created for customer ${customerId}`);
  return session;
}

/**
 * Add a subscription item (addon) to an existing subscription.
 * @param {string} subscriptionId - Stripe subscription ID
 * @param {string} priceId - Price ID for the addon
 * @returns {Object} Stripe Subscription Item
 */
async function addSubscriptionItem(subscriptionId, priceId) {
  const s = getStripe();
  if (!s) throw new Error('Stripe is not configured.');

  const item = await s.subscriptionItems.create({
    subscription: subscriptionId,
    price: priceId,
  });

  logger.info(`Stripe subscription item added: ${item.id} to ${subscriptionId}`);
  return item;
}

/**
 * Construct and verify a Stripe webhook event.
 * @param {Buffer|string} rawBody - Raw request body
 * @param {string} signature - Stripe-Signature header
 * @returns {Object} Verified Stripe event
 */
function constructWebhookEvent(rawBody, signature) {
  const s = getStripe();
  if (!s) throw new Error('Stripe is not configured.');

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    throw new Error('STRIPE_WEBHOOK_SECRET not set.');
  }

  return s.webhooks.constructEvent(rawBody, signature, webhookSecret);
}

/**
 * Mapping of tier names to Stripe Price IDs from env vars.
 */
function getPriceIdForTier(tier) {
  const mapping = {
    Starter: process.env.STRIPE_PRICE_STARTER_MONTHLY,
    Professional: process.env.STRIPE_PRICE_PRO_MONTHLY,
    Enterprise: process.env.STRIPE_PRICE_ENTERPRISE_MONTHLY,
  };
  return mapping[tier] || null;
}

module.exports = {
  initStripe,
  getStripe,
  createCustomer,
  createSubscription,
  updateSubscription,
  cancelSubscription,
  getInvoices,
  createCheckoutSession,
  createPortalSession,
  addSubscriptionItem,
  constructWebhookEvent,
  getPriceIdForTier,
};
