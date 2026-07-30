const mongoose = require('mongoose');

const heartbeatSchema = new mongoose.Schema(
  {
    license: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'License',
      required: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: true,
    },
    instanceUrl: { type: String, trim: true },
    activeUsers: { type: Number, default: 0 },
    totalUsers: { type: Number, default: 0 },
    modulesInUse: [{ type: String }],
    version: { type: String, trim: true },
    uptime: { type: Number, default: 0 },
    ipAddress: { type: String },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

heartbeatSchema.index({ license: 1, timestamp: -1 });
heartbeatSchema.index({ client: 1 });

module.exports = mongoose.model('Heartbeat', heartbeatSchema);
