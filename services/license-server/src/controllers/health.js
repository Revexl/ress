const Client = require('../models/Client');
const License = require('../models/License');
const Heartbeat = require('../models/Heartbeat');
const HealthScore = require('../models/HealthScore');
const logger = require('../services/logger');

// Weight each factor equally at 25%
const WEIGHTS = { heartbeat: 0.25, utilization: 0.25, renewal: 0.25, growth: 0.25 };

function calcHeartbeatScore(lastSeen) {
  if (!lastSeen) return 0;
  const hoursAgo = (Date.now() - new Date(lastSeen).getTime()) / (1000 * 60 * 60);
  if (hoursAgo < 2) return 100;
  if (hoursAgo < 24) return 80;
  if (hoursAgo < 72) return 50;
  if (hoursAgo < 168) return 20;
  return 0;
}

function calcRenewalScore(license) {
  if (!license || !license.expiresAt) return 50; // no expiry = perpetual
  const daysLeft = (new Date(license.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  if (daysLeft > 90) return 100;
  if (daysLeft > 60) return 80;
  if (daysLeft > 30) return 60;
  if (daysLeft > 14) return 40;
  if (daysLeft > 0) return 20;
  return 0; // expired
}

function calcUtilizationScore(license) {
  if (!license || !license.modules) return 50;
  const total = license.modules.length;
  const enabled = license.modules.filter(m => m.enabled).length;
  if (total === 0) return 50;
  const ratio = enabled / total;
  return Math.round(ratio * 100);
}

function calcGrowthScore(client) {
  // Simple: based on client age and activity
  if (!client || !client.createdAt) return 50;
  const monthsActive = (Date.now() - new Date(client.createdAt).getTime()) / (1000 * 60 * 60 * 24 * 30);
  if (monthsActive < 1) return 90; // new = high potential
  if (monthsActive < 3) return 70;
  if (monthsActive < 12) return 60;
  return 50; // established
}

function getStatus(score) {
  if (score >= 70) return 'healthy';
  if (score >= 40) return 'at_risk';
  return 'critical';
}

function getTrend(current, previous) {
  const diff = current - previous;
  if (diff > 5) return 'improving';
  if (diff < -5) return 'declining';
  return 'stable';
}

async function getHealthScores(req, res) {
  try {
    const clients = await Client.find({ status: { $ne: 'archived' } }).lean();
    const scores = [];

    for (const client of clients) {
      let healthScore = await HealthScore.findOne({ client: client._id }).lean();
      if (!healthScore) {
        healthScore = { scores: { heartbeat: 50, utilization: 50, renewal: 50, growth: 50 }, overall: 50, status: 'at_risk', trend: 'stable' };
      }
      scores.push({
        clientId: client._id,
        clientName: client.company || client.name || 'Unknown',
        clientCode: client.clientCode,
        ...healthScore,
      });
    }

    // Sort by overall score ascending (worst first)
    scores.sort((a, b) => a.overall - b.overall);

    // Summary counts
    const summary = {
      healthy: scores.filter(s => s.status === 'healthy').length,
      at_risk: scores.filter(s => s.status === 'at_risk').length,
      critical: scores.filter(s => s.status === 'critical').length,
      total: scores.length,
      averageScore: scores.length > 0 ? Math.round(scores.reduce((s, h) => s + h.overall, 0) / scores.length) : 0,
    };

    res.json({ summary, scores });
  } catch (err) {
    logger.error(`Health scores error: ${err.message}`);
    res.status(500).json({ error: 'Failed to retrieve health scores.' });
  }
}

async function recalculate(req, res) {
  try {
    const clients = await Client.find({ status: { $ne: 'archived' } }).lean();
    let updated = 0;

    for (const client of clients) {
      // Get latest heartbeat
      const heartbeat = await Heartbeat.findOne({ licenseKey: { $exists: true } })
        .sort({ lastSeen: -1 }).lean(); // simplified — ideally filter by client

      // Get active license
      const license = await License.findOne({ client: client._id, status: 'active' }).lean();

      const heartbeatScore = calcHeartbeatScore(heartbeat?.lastSeen);
      const utilizationScore = calcUtilizationScore(license);
      const renewalScore = calcRenewalScore(license);
      const growthScore = calcGrowthScore(client);

      const overall = Math.round(
        heartbeatScore * WEIGHTS.heartbeat +
        utilizationScore * WEIGHTS.utilization +
        renewalScore * WEIGHTS.renewal +
        growthScore * WEIGHTS.growth
      );

      const existing = await HealthScore.findOne({ client: client._id });
      const previousOverall = existing ? existing.overall : overall;

      await HealthScore.findOneAndUpdate(
        { client: client._id },
        {
          scores: {
            heartbeat: heartbeatScore,
            utilization: utilizationScore,
            renewal: renewalScore,
            growth: growthScore,
          },
          overall,
          previousOverall,
          status: getStatus(overall),
          trend: getTrend(overall, previousOverall),
          lastCalculated: new Date(),
        },
        { upsert: true, new: true }
      );

      updated++;
    }

    logger.info(`Health scores recalculated for ${updated} clients.`);
    res.json({ message: `Recalculated health scores for ${updated} clients.`, updated });
  } catch (err) {
    logger.error(`Health recalculate error: ${err.message}`);
    res.status(500).json({ error: 'Failed to recalculate health scores.' });
  }
}

module.exports = { getHealthScores, recalculate };
