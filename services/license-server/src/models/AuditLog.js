const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    license: { type: mongoose.Schema.Types.ObjectId, ref: 'License' },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
    event: {
      type: String,
      required: true,
      enum: [
        'created',
        'activated',
        'validated',
        'heartbeat',
        'module_added',
        'module_removed',
        'regenerated',
        'expired',
        'revoked',
        'suspended',
        'reactivated',
        'upgraded',
        'downgraded',
      ],
    },
    details: { type: mongoose.Schema.Types.Mixed },
    ipAddress: { type: String },
    instanceUrl: { type: String },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

auditLogSchema.index({ license: 1, timestamp: -1 });
auditLogSchema.index({ client: 1, timestamp: -1 });
auditLogSchema.index({ event: 1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
