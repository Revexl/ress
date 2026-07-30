const License = require('../models/License');
const Client = require('../models/Client');
const catalog = require('../products/catalog');
const logger = require('../services/logger');

// Blended monthly revenue per license, resolved per (product, tier) from the shared
// product catalog — so the dashboard rolls up the whole portfolio, not just Ancorh,
// and matches tier names exactly (the old lowercase map silently scored capitalised
// tiers as 0).
const priceOf = (lic) => catalog.mrrFor(lic.product || 'ancorh', lic.tier);

async function getSummary(req, res) {
  try {
    const licenses = await License.find({ status: 'active' }).populate('client').lean();
    const allLicenses = await License.find().lean();
    const clients = await Client.find().lean();

    // MRR — sum of active license tier pricing (portfolio-wide, per product+tier)
    const mrr = licenses.reduce((sum, lic) => sum + priceOf(lic), 0);
    const arr = mrr * 12;

    // ARPU — average revenue per active user/client
    const activeClients = new Set(licenses.map(l => String(l.client?._id || l.client))).size;
    const arpu = activeClients > 0 ? Math.round(mrr / activeClients) : 0;

    // Churn — licenses that expired or were revoked in the last 30 days
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const churned = allLicenses.filter(l =>
      (l.status === 'expired' || l.status === 'revoked') &&
      l.updatedAt && new Date(l.updatedAt) >= thirtyDaysAgo
    );
    const churnCount = churned.length;
    const totalAtStart = allLicenses.filter(l =>
      l.createdAt && new Date(l.createdAt) < thirtyDaysAgo
    ).length;
    const churnRate = totalAtStart > 0 ? Math.round((churnCount / totalAtStart) * 100) : 0;

    // Expansion — licenses upgraded in last 30 days
    const expansionRevenue = allLicenses.filter(l =>
      l.status === 'active' &&
      l.updatedAt && new Date(l.updatedAt) >= thirtyDaysAgo &&
      l.createdAt && new Date(l.createdAt) < thirtyDaysAgo
    ).reduce((sum, l) => sum + priceOf(l), 0);

    // LTV — average lifetime value (ARPU * avg lifetime in months)
    const avgLifetimeMonths = 24; // default assumption
    const ltv = arpu * avgLifetimeMonths;

    // Revenue by tier
    const revenueByTier = {};
    licenses.forEach(lic => {
      const tier = lic.tier || 'Free';
      revenueByTier[tier] = (revenueByTier[tier] || 0) + priceOf(lic);
    });

    // Revenue by product (portfolio roll-up on the shared license server)
    const revenueByProduct = {};
    licenses.forEach(lic => {
      const p = lic.product || 'ancorh';
      revenueByProduct[p] = (revenueByProduct[p] || 0) + priceOf(lic);
    });

    // Licenses by tier count
    const licensesByTier = {};
    licenses.forEach(lic => {
      const tier = lic.tier || 'free';
      licensesByTier[tier] = (licensesByTier[tier] || 0) + 1;
    });

    res.json({
      mrr,
      arr,
      arpu,
      ltv,
      churnRate,
      churnCount,
      expansionRevenue,
      activeClients,
      totalClients: clients.length,
      totalLicenses: allLicenses.length,
      activeLicenses: licenses.length,
      revenueByTier,
      revenueByProduct,
      licensesByTier,
    });
  } catch (err) {
    logger.error(`Revenue summary error: ${err.message}`);
    res.status(500).json({ error: 'Failed to calculate revenue summary.' });
  }
}

async function getTrend(req, res) {
  try {
    const months = parseInt(req.query.months) || 12;
    const trend = [];

    for (let i = months - 1; i >= 0; i--) {
      const date = new Date();
      date.setMonth(date.getMonth() - i);
      const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
      const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59);

      // Count active licenses during that month
      const activeDuringMonth = await License.countDocuments({
        createdAt: { $lte: monthEnd },
        $or: [
          { status: 'active' },
          { expiresAt: { $gte: monthStart } },
        ],
      });

      // Estimate MRR for that month based on active licenses
      const licensesInMonth = await License.find({
        createdAt: { $lte: monthEnd },
        $or: [
          { status: 'active' },
          { expiresAt: { $gte: monthStart } },
        ],
      }).lean();

      const monthMRR = licensesInMonth.reduce((sum, l) => sum + (TIER_PRICING[l.tier] || 0), 0);

      // Count new clients that month
      const newClients = await Client.countDocuments({
        createdAt: { $gte: monthStart, $lte: monthEnd },
      });

      // Count churned that month
      const churnedCount = await License.countDocuments({
        status: { $in: ['expired', 'revoked'] },
        updatedAt: { $gte: monthStart, $lte: monthEnd },
      });

      trend.push({
        month: monthStart.toISOString().slice(0, 7), // YYYY-MM
        mrr: monthMRR,
        activeLicenses: activeDuringMonth,
        newClients,
        churned: churnedCount,
      });
    }

    res.json(trend);
  } catch (err) {
    logger.error(`Revenue trend error: ${err.message}`);
    res.status(500).json({ error: 'Failed to calculate revenue trend.' });
  }
}

module.exports = { getSummary, getTrend };
