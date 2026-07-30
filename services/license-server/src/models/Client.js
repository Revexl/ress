const mongoose = require('mongoose');
const crypto = require('crypto');

const clientSchema = new mongoose.Schema(
  {
    clientId: {
      type: String,
      required: true,
      unique: true,
      default: () => `CLI-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    },
    name: { type: String, required: true, trim: true },
    contactEmail: { type: String, required: true, trim: true, lowercase: true },
    contactPhone: { type: String, trim: true },
    company: { type: String, required: true, trim: true },
    address: { type: String, trim: true },
    deploymentType: {
      type: String,
      enum: ['saas', 'dedicated', 'on-premise'],
      default: 'saas',
    },
    region: { type: String, trim: true },
    salesRep: { type: String, trim: true },
    contractStartDate: { type: Date },
    contractEndDate: { type: Date },
    paymentStatus: {
      type: String,
      enum: ['active', 'trial', 'overdue', 'suspended', 'cancelled'],
      default: 'trial',
    },
    stripeCustomerId: { type: String, trim: true },
    notes: { type: String },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

clientSchema.index({ company: 1 });
clientSchema.index({ paymentStatus: 1 });
clientSchema.index({ isActive: 1 });

module.exports = mongoose.model('Client', clientSchema);
