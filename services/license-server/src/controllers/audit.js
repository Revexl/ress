const License = require('../models/License');
const Client = require('../models/Client');
const Heartbeat = require('../models/Heartbeat');
const AuditLog = require('../models/AuditLog');
const logger = require('../services/logger');

async function getComplianceReport(req, res) {
  try {
    const licenses = await License.find()
      .populate('client', 'clientId name company paymentStatus')
      .lean();

    const summary = {
      total: licenses.length,
      active: 0,
      expired: 0,
      revoked: 0,
      inactive: 0,
      perpetual: 0,
    };

    const report = licenses.map((lic) => {
      const isExpired = !lic.perpetual && lic.expiresAt && new Date() > new Date(lic.expiresAt);
      const status = lic.revokedAt
        ? 'revoked'
        : !lic.isActive
          ? 'inactive'
          : isExpired
            ? 'expired'
            : 'active';

      summary[status]++;
      if (lic.perpetual) summary.perpetual++;

      return {
        licenseId: lic.licenseId,
        client: lic.client,
        tier: lic.tier,
        status,
        expiresAt: lic.expiresAt,
        perpetual: lic.perpetual,
        userLimit: lic.userLimit,
        lastHeartbeatAt: lic.lastHeartbeatAt,
        lastValidatedAt: lic.lastValidatedAt,
      };
    });

    return res.json({ summary, licenses: report });
  } catch (err) {
    logger.error(`Compliance report error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function getExpiringLicenses(req, res) {
  try {
    const days = parseInt(req.query.days, 10) || 30;
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + days);

    const licenses = await License.find({
      isActive: true,
      perpetual: false,
      expiresAt: { $ne: null, $lte: futureDate, $gte: new Date() },
      revokedAt: null,
    })
      .populate('client', 'clientId name company contactEmail')
      .sort({ expiresAt: 1 })
      .lean();

    const result = licenses.map((lic) => ({
      ...lic,
      daysRemaining: Math.ceil((new Date(lic.expiresAt) - Date.now()) / (1000 * 60 * 60 * 24)),
    }));

    return res.json({ count: result.length, days, licenses: result });
  } catch (err) {
    logger.error(`Expiring licenses error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function getOverdueClients(req, res) {
  try {
    const clients = await Client.find({ paymentStatus: 'overdue', isActive: true })
      .sort({ updatedAt: -1 })
      .lean();

    return res.json({ count: clients.length, clients });
  } catch (err) {
    logger.error(`Overdue clients error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function getUsageStats(req, res) {
  try {
    const stats = await Heartbeat.aggregate([
      {
        $group: {
          _id: '$client',
          totalHeartbeats: { $sum: 1 },
          avgActiveUsers: { $avg: '$activeUsers' },
          maxActiveUsers: { $max: '$activeUsers' },
          avgTotalUsers: { $avg: '$totalUsers' },
          lastHeartbeat: { $max: '$timestamp' },
          avgUptime: { $avg: '$uptime' },
        },
      },
      {
        $lookup: {
          from: 'clients',
          localField: '_id',
          foreignField: '_id',
          as: 'client',
        },
      },
      { $unwind: '$client' },
      {
        $project: {
          clientId: '$client.clientId',
          clientName: '$client.name',
          company: '$client.company',
          totalHeartbeats: 1,
          avgActiveUsers: { $round: ['$avgActiveUsers', 1] },
          maxActiveUsers: 1,
          avgTotalUsers: { $round: ['$avgTotalUsers', 1] },
          lastHeartbeat: 1,
          avgUptime: { $round: ['$avgUptime', 0] },
        },
      },
      { $sort: { lastHeartbeat: -1 } },
    ]);

    return res.json({ count: stats.length, stats });
  } catch (err) {
    logger.error(`Usage stats error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function getInactiveClients(req, res) {
  try {
    const days = parseInt(req.query.days, 10) || 7;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const inactiveLicenses = await License.find({
      isActive: true,
      revokedAt: null,
      $or: [
        { lastHeartbeatAt: { $lt: cutoff } },
        { lastHeartbeatAt: null },
      ],
    })
      .populate('client', 'clientId name company contactEmail')
      .sort({ lastHeartbeatAt: 1 })
      .lean();

    return res.json({ count: inactiveLicenses.length, days, licenses: inactiveLicenses });
  } catch (err) {
    logger.error(`Inactive clients error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function getViolations(req, res) {
  try {
    const violations = await AuditLog.find({
      event: 'heartbeat',
      'details.violation': true,
    })
      .populate('license', 'licenseId licenseKey tier userLimit')
      .populate('client', 'clientId name company')
      .sort({ timestamp: -1 })
      .limit(100)
      .lean();

    return res.json({ count: violations.length, violations });
  } catch (err) {
    logger.error(`Violations error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

module.exports = {
  getComplianceReport,
  getExpiringLicenses,
  getOverdueClients,
  getUsageStats,
  getInactiveClients,
  getViolations,
};
