/**
 * UserAuditLog.js — Audit trail for user/auth actions on the License Server.
 *
 * Separate from the license-centric AuditLog model (which has a strict enum
 * for license lifecycle events). This collection tracks who did what to
 * which user account.
 *
 * Recorded events include:
 *   auth.login.success            — successful sign-in
 *   auth.login.failure            — failed sign-in (wrong password, etc.)
 *   auth.change_password.success  — user changed own password
 *   auth.change_password.failure  — wrong current password
 *   user.created                  — superadmin created a new user
 *   user.updated                  — role / fullName / isActive changed
 *   user.deleted                  — soft-delete (isActive=false) or hard-delete
 *   user.reset_password           — superadmin reset another user's password
 *   user.unlocked                 — superadmin cleared a lockout
 */

const mongoose = require('mongoose');

const userAuditLogSchema = new mongoose.Schema({
    actorId:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    actorUsername: { type: String, index: true },

    // Target of the action (may equal actor for own-password changes)
    targetId:       { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    targetUsername: { type: String },

    action:    { type: String, required: true, index: true },
    details:   { type: mongoose.Schema.Types.Mixed },

    ip:        { type: String },
    userAgent: { type: String },

    timestamp: { type: Date, default: Date.now, index: true },
}, { timestamps: false });

userAuditLogSchema.index({ actorId: 1, timestamp: -1 });
userAuditLogSchema.index({ targetId: 1, timestamp: -1 });

module.exports = mongoose.model('UserAuditLog', userAuditLogSchema);
