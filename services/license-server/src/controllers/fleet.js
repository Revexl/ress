const Client = require('../models/Client');
const License = require('../models/License');
const Heartbeat = require('../models/Heartbeat');
const AuditLog = require('../models/AuditLog');
const logger = require('../services/logger');

async function getFleetHealth(req, res) {
  try {
    const clients = await Client.find({ status: { $ne: 'archived' } }).lean();
    const licenses = await License.find().populate('client', 'company name clientId').lean();
    const heartbeats = await Heartbeat.find().sort({ lastSeen: -1 }).lean();

    // Build per-client fleet view
    const fleet = [];

    for (const client of clients) {
      const clientLicenses = licenses.filter(l => String(l.client?._id || l.client) === String(client._id));
      const activeLicense = clientLicenses.find(l => l.isActive);
      const latestHeartbeat = heartbeats.find(h => clientLicenses.some(l => l.licenseKey === h.licenseKey));

      let status = 'unknown';
      if (latestHeartbeat) {
        const mins = (Date.now() - new Date(latestHeartbeat.lastSeen).getTime()) / 60000;
        if (mins < 120) status = 'online';
        else if (mins < 1440) status = 'idle';
        else status = 'offline';
      } else if (activeLicense) {
        status = 'no-heartbeat';
      }

      fleet.push({
        clientId: client.clientId,
        company: client.company || client.name,
        tier: activeLicense?.tier || 'none',
        licenseKey: activeLicense?.licenseKey ? `${activeLicense.licenseKey.slice(0, 12)}...` : null,
        isActive: activeLicense?.isActive || false,
        modules: activeLicense?.modules?.filter(m => m.enabled).length || 0,
        totalModules: activeLicense?.modules?.length || 0,
        userLimit: activeLicense?.userLimit || 0,
        expiresAt: activeLicense?.expiresAt,
        daysUntilExpiry: activeLicense?.expiresAt ? Math.ceil((new Date(activeLicense.expiresAt) - Date.now()) / 86400000) : null,
        version: latestHeartbeat?.version || '—',
        lastHeartbeat: latestHeartbeat?.lastSeen || null,
        status,
        deploymentType: activeLicense?.deploymentType || '—',
      });
    }

    // Summary stats
    const summary = {
      totalClients: fleet.length,
      online: fleet.filter(f => f.status === 'online').length,
      idle: fleet.filter(f => f.status === 'idle').length,
      offline: fleet.filter(f => f.status === 'offline' || f.status === 'no-heartbeat').length,
      expiringIn30d: fleet.filter(f => f.daysUntilExpiry !== null && f.daysUntilExpiry <= 30 && f.daysUntilExpiry > 0).length,
      expired: fleet.filter(f => f.daysUntilExpiry !== null && f.daysUntilExpiry <= 0).length,
      byTier: {},
      byDeployment: {},
    };
    fleet.forEach(f => {
      summary.byTier[f.tier] = (summary.byTier[f.tier] || 0) + 1;
      summary.byDeployment[f.deploymentType] = (summary.byDeployment[f.deploymentType] || 0) + 1;
    });

    // Recent activity
    const recentActivity = await AuditLog.find()
      .sort({ timestamp: -1 }).limit(20)
      .populate('client', 'company clientId')
      .lean();

    res.json({ success: true, summary, fleet, recentActivity });
  } catch (err) {
    logger.error(`Fleet health error: ${err.message}`);
    res.status(500).json({ error: 'Failed to get fleet health.' });
  }
}

module.exports = { getFleetHealth };
