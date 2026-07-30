const mongoose = require('mongoose');

const healthScoreSchema = new mongoose.Schema({
  client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, unique: true },
  scores: {
    heartbeat:  { type: Number, default: 0, min: 0, max: 100 },
    utilization: { type: Number, default: 0, min: 0, max: 100 },
    renewal:    { type: Number, default: 0, min: 0, max: 100 },
    growth:     { type: Number, default: 0, min: 0, max: 100 },
  },
  overall: { type: Number, default: 0, min: 0, max: 100 },
  status: { type: String, enum: ['healthy', 'at_risk', 'critical'], default: 'healthy' },
  trend: { type: String, enum: ['improving', 'stable', 'declining'], default: 'stable' },
  previousOverall: { type: Number, default: 0 },
  lastCalculated: { type: Date, default: Date.now },
}, { timestamps: true });

healthScoreSchema.index({ overall: 1 });
healthScoreSchema.index({ status: 1 });

module.exports = mongoose.model('HealthScore', healthScoreSchema);
