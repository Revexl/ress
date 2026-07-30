/**
 * User.js — Operator/admin accounts for the License Server.
 *
 * Distinct from the platform's User collection. These users administer the
 * License Server itself (issue licenses, manage clients, view billing).
 *
 * Role-based access:
 *   superadmin — user management + everything below
 *   admin      — licenses + clients + billing + audit (no user mgmt)
 *   operator   — issue/regenerate licenses + manage clients (no revoke/delete)
 *   auditor    — read-only including audit logs and compliance reports
 *   viewer     — read-only catalog (clients + licenses)
 *
 * Security baked in:
 *   - bcrypt rounds 12
 *   - Account lockout after 5 failed logins → 30 min cooldown
 *   - mustChangePassword flag forces a rotation on next login
 *     (set on bootstrap admin + on superadmin password resets)
 *   - passwordChangedAt invalidates older JWTs after a rotation
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['superadmin', 'admin', 'operator', 'auditor', 'viewer'];

const BCRYPT_ROUNDS = 12;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 30;

const userSchema = new mongoose.Schema({
    // Login identity — email format enforced at controller layer
    username: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
        index: true,
    },
    passwordHash:   { type: String, required: true },
    fullName:       { type: String, trim: true },

    role: {
        type: String,
        enum: ROLES,
        default: 'viewer',
        required: true,
        index: true,
    },

    isActive: { type: Boolean, default: true, index: true },

    // Forces a password change at next login (set on bootstrap + admin reset)
    mustChangePassword: { type: Boolean, default: false },

    // Brute-force protection
    failedLoginCount: { type: Number, default: 0 },
    lockedUntil:      { type: Date, default: null },
    lastLoginAt:      { type: Date, default: null },
    lastLoginIP:      { type: String, default: null },

    // Rotation tracking — JWT iat must be ≥ passwordChangedAt to be valid.
    // Protects against using old tokens after password rotation.
    passwordChangedAt: { type: Date, default: () => new Date() },

    // Provenance
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

    // RESS federation link. Populated the first time a user signs in via
    // a Portal-issued (RESS) JWT. Once set, ELS resolves the ELS User
    // straight from Principal.sub without an email fallback. Unique when
    // present; null-safe so pre-federation users don't collide.
    portalUserId: { type: String, default: null, index: true, sparse: true, unique: true },
}, { timestamps: true });

// ── Convenience accessors ────────────────────────────────────────────────────

userSchema.methods.isLocked = function () {
    return !!(this.lockedUntil && this.lockedUntil > new Date());
};

userSchema.methods.minutesUntilUnlock = function () {
    if (!this.isLocked()) return 0;
    return Math.ceil((this.lockedUntil - new Date()) / 60000);
};

userSchema.methods.recordFailedLogin = async function () {
    this.failedLoginCount = (this.failedLoginCount || 0) + 1;
    if (this.failedLoginCount >= MAX_FAILED_ATTEMPTS) {
        this.lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60000);
    }
    await this.save();
};

userSchema.methods.recordSuccessfulLogin = async function (ip) {
    this.failedLoginCount = 0;
    this.lockedUntil = null;
    this.lastLoginAt = new Date();
    if (ip) this.lastLoginIP = ip;
    await this.save();
};

userSchema.methods.verifyPassword = function (plaintext) {
    return bcrypt.compare(plaintext, this.passwordHash);
};

userSchema.methods.setPassword = async function (plaintext) {
    this.passwordHash = await bcrypt.hash(plaintext, BCRYPT_ROUNDS);
    this.passwordChangedAt = new Date();
    this.mustChangePassword = false;
    this.failedLoginCount = 0;
    this.lockedUntil = null;
};

// Strip secrets from JSON serialization (so passwordHash never leaks via API)
userSchema.set('toJSON', {
    virtuals: false,
    transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
    },
});

userSchema.statics.ROLES = ROLES;
userSchema.statics.BCRYPT_ROUNDS = BCRYPT_ROUNDS;
userSchema.statics.MAX_FAILED_ATTEMPTS = MAX_FAILED_ATTEMPTS;
userSchema.statics.LOCKOUT_MINUTES = LOCKOUT_MINUTES;

// Hash on first save when passwordHash is given as a raw string and we want
// to be safe. Caller should use setPassword() — this is a belt-and-braces
// guard in case someone forgets.
//
// NOTE: Modern Mongoose (≥5) requires async pre-hooks to NOT take a `next`
// parameter and NOT call it — the returned promise is the completion signal.
// Earlier versions of this code passed `next` and called it, which threw
// "next is not a function" under newer mongoose builds.
userSchema.pre('save', async function () {
    if (this.isModified('passwordHash') && this.passwordHash && !this.passwordHash.startsWith('$2')) {
        this.passwordHash = await bcrypt.hash(this.passwordHash, BCRYPT_ROUNDS);
        this.passwordChangedAt = new Date();
    }
});

const User = mongoose.model('User', userSchema);
module.exports = User;
