const cron = require('node-cron');
const License = require('../models/License');
const Client = require('../models/Client');
const AuditLog = require('../models/AuditLog');
const { sendExpiryWarning, sendViolationAlert } = require('./notifications');
const logger = require('./logger');

async function checkExpiredLicenses() {
  try {
    const now = new Date();

    // Find licenses that have expired but are still marked active
    const expiredLicenses = await License.find({
      isActive: true,
      perpetual: false,
      expiresAt: { $ne: null, $lt: now },
      revokedAt: null,
    }).populate('client');

    for (const license of expiredLicenses) {
      license.isActive = false;
      await license.save();

      await AuditLog.create({
        license: license._id,
        client: license.client?._id,
        event: 'expired',
        details: { expiresAt: license.expiresAt },
      });

      logger.info(`License expired: ${license.licenseId}`);
    }

    // Send warnings for licenses expiring within 30 days
    const warningDate = new Date();
    warningDate.setDate(warningDate.getDate() + 30);

    const expiringLicenses = await License.find({
      isActive: true,
      perpetual: false,
      expiresAt: { $ne: null, $lte: warningDate, $gte: now },
      revokedAt: null,
    }).populate('client');

    for (const license of expiringLicenses) {
      if (license.client) {
        const daysRemaining = Math.ceil(
          (license.expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
        );

        // Send warnings at 30, 14, 7, 3, 1 days
        if ([30, 14, 7, 3, 1].includes(daysRemaining)) {
          await sendExpiryWarning(license.client, license, daysRemaining);
        }
      }
    }

    logger.info(`Expiry check complete. ${expiredLicenses.length} expired, ${expiringLicenses.length} expiring soon.`);
  } catch (err) {
    logger.error(`checkExpiredLicenses error: ${err.message}`);
  }
}

async function checkInactiveHeartbeats() {
  try {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);

    const inactiveLicenses = await License.find({
      isActive: true,
      revokedAt: null,
      lastHeartbeatAt: { $lt: cutoff },
    }).populate('client');

    for (const license of inactiveLicenses) {
      await AuditLog.create({
        license: license._id,
        client: license.client?._id,
        event: 'heartbeat',
        details: {
          alert: 'inactive',
          lastHeartbeatAt: license.lastHeartbeatAt,
          daysSinceHeartbeat: Math.ceil(
            (Date.now() - license.lastHeartbeatAt.getTime()) / (1000 * 60 * 60 * 24)
          ),
        },
      });

      logger.warn(`Inactive license detected: ${license.licenseId} (no heartbeat since ${license.lastHeartbeatAt.toISOString()})`);
    }

    logger.info(`Inactive heartbeat check complete. ${inactiveLicenses.length} inactive.`);
  } catch (err) {
    logger.error(`checkInactiveHeartbeats error: ${err.message}`);
  }
}

async function checkOverduePayments() {
  try {
    const overdueClients = await Client.find({
      paymentStatus: 'overdue',
      isActive: true,
    });

    for (const client of overdueClients) {
      // Check how long they've been overdue (using updatedAt as proxy)
      const daysOverdue = Math.ceil(
        (Date.now() - client.updatedAt.getTime()) / (1000 * 60 * 60 * 24)
      );

      if (daysOverdue > 30) {
        // Suspend their licenses
        const licenses = await License.find({ client: client._id, isActive: true });

        for (const license of licenses) {
          license.isActive = false;
          await license.save();

          await AuditLog.create({
            license: license._id,
            client: client._id,
            event: 'suspended',
            details: { reason: 'Payment overdue > 30 days', daysOverdue },
          });

          logger.warn(`License suspended due to overdue payment: ${license.licenseId}`);
        }

        client.paymentStatus = 'suspended';
        await client.save();

        logger.warn(`Client suspended: ${client.clientId} (${daysOverdue} days overdue)`);
      }
    }

    logger.info(`Overdue payment check complete. ${overdueClients.length} overdue clients.`);
  } catch (err) {
    logger.error(`checkOverduePayments error: ${err.message}`);
  }
}

function startScheduler() {
  // Run daily at 6:00 AM
  cron.schedule('0 6 * * *', async () => {
    logger.info('Running daily scheduled tasks...');
    await checkExpiredLicenses();
    await checkInactiveHeartbeats();
    await checkOverduePayments();
    logger.info('Daily scheduled tasks completed.');
  });

  logger.info('Scheduler initialized. Daily tasks run at 06:00 AM.');
}

module.exports = {
  startScheduler,
  checkExpiredLicenses,
  checkInactiveHeartbeats,
  checkOverduePayments,
};
