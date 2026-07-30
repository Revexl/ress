/**
 * users.js controller — superadmin-only user management.
 *
 * Endpoints (mounted under /api/users):
 *   GET    /                — list all users
 *   GET    /:id             — single user
 *   POST   /                — create user (superadmin)
 *   PUT    /:id             — update fullName / role / isActive
 *   POST   /:id/reset-password — issue a temp password, mustChangePassword=true
 *   POST   /:id/unlock      — clear lockedUntil + failedLoginCount
 *   DELETE /:id             — soft delete (isActive=false)
 *
 * Self-protection guards:
 *   - Cannot delete or disable yourself
 *   - Cannot demote yourself (role change is allowed only if not self)
 *   - Cannot disable the LAST active superadmin (system would lock itself out)
 */

const User = require('../models/User');
const UserAuditLog = require('../models/UserAuditLog');
const { validatePassword, describePolicy } = require('../services/passwordPolicy');
const logger = require('../services/logger');
const crypto = require('crypto');

const ROLES = User.ROLES;

function clientIP(req) {
    return req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket?.remoteAddress || null;
}

async function audit(req, action, target, details = {}) {
    try {
        await UserAuditLog.create({
            actorId:       req.user?._id,
            actorUsername: req.user?.username,
            targetId:      target?._id,
            targetUsername: target?.username,
            action,
            details,
            ip: clientIP(req),
            userAgent: req.headers['user-agent'],
        });
    } catch (err) {
        logger.error(`[audit] users write failed: ${err.message}`);
    }
}

// Generate a random temp password that passes the policy.
// Format: XXXX-XXXX-XXXX-XX (each segment mixed letters + digits + symbol)
function generateTempPassword() {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';     // no I, O
    const lower = 'abcdefghjkmnpqrstuvwxyz';      // no i, l, o
    const digit = '23456789';                     // no 0, 1
    const sym   = '!@#$%^&*';
    const all   = upper + lower + digit + sym;
    const pick = (set) => set[crypto.randomInt(0, set.length)];
    // Guarantee one of each class
    let chars = [pick(upper), pick(lower), pick(digit), pick(sym)];
    for (let i = chars.length; i < 14; i++) chars.push(pick(all));
    // Shuffle
    for (let i = chars.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
}

function isValidEmail(str) {
    return typeof str === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str);
}

// ───────────────────────────────────────────────────────────────────────────────

async function list(req, res) {
    try {
        const users = await User.find({}, { passwordHash: 0 })
            .populate('createdBy', 'username')
            .sort({ createdAt: -1 })
            .lean();
        // Decorate with lockout status flag
        const now = Date.now();
        for (const u of users) {
            u.isLocked = !!(u.lockedUntil && new Date(u.lockedUntil).getTime() > now);
        }
        res.json(users);
    } catch (err) {
        logger.error(`users.list: ${err.message}`);
        res.status(500).json({ error: 'Internal server error.' });
    }
}

async function getById(req, res) {
    try {
        const user = await User.findById(req.params.id, { passwordHash: 0 })
            .populate('createdBy', 'username')
            .lean();
        if (!user) return res.status(404).json({ error: 'User not found.' });
        user.isLocked = !!(user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now());
        res.json(user);
    } catch (err) {
        logger.error(`users.getById: ${err.message}`);
        res.status(500).json({ error: 'Internal server error.' });
    }
}

async function create(req, res) {
    try {
        const { username, password, fullName, role } = req.body || {};
        if (!username || !password) {
            return res.status(400).json({ error: 'username and password are required.' });
        }
        if (!isValidEmail(username)) {
            return res.status(400).json({ error: 'username must be a valid email address.' });
        }
        if (role && !ROLES.includes(role)) {
            return res.status(400).json({ error: `Invalid role. Must be one of: ${ROLES.join(', ')}.` });
        }

        const policy = validatePassword(password);
        if (!policy.valid) {
            return res.status(400).json({ error: 'Password does not meet policy.', errors: policy.errors, policy: describePolicy() });
        }

        const cleanUsername = username.trim().toLowerCase();
        const existing = await User.findOne({ username: cleanUsername });
        if (existing) {
            return res.status(409).json({ error: 'A user with that username already exists.' });
        }

        const user = new User({
            username:  cleanUsername,
            fullName:  fullName || '',
            role:      role || 'viewer',
            isActive:  true,
            createdBy: req.user._id,
            passwordHash: 'placeholder',
        });
        await user.setPassword(password);
        await user.save();

        await audit(req, 'user.created', user, { role: user.role });
        const out = user.toJSON();
        res.status(201).json(out);
    } catch (err) {
        logger.error(`users.create: ${err.message}`);
        res.status(500).json({ error: 'Internal server error.' });
    }
}

async function update(req, res) {
    try {
        const target = await User.findById(req.params.id);
        if (!target) return res.status(404).json({ error: 'User not found.' });

        const { fullName, role, isActive } = req.body || {};
        const isSelf = String(target._id) === String(req.user._id);

        if (role && !ROLES.includes(role)) {
            return res.status(400).json({ error: `Invalid role.` });
        }
        if (isSelf && role && role !== target.role) {
            return res.status(400).json({ error: 'You cannot change your own role.' });
        }
        if (isSelf && isActive === false) {
            return res.status(400).json({ error: 'You cannot deactivate yourself.' });
        }

        // Prevent locking out the system by demoting/deactivating the last active superadmin
        if (target.role === 'superadmin' && (role && role !== 'superadmin' || isActive === false)) {
            const otherSuperadmins = await User.countDocuments({
                _id: { $ne: target._id }, role: 'superadmin', isActive: true,
            });
            if (otherSuperadmins === 0) {
                return res.status(400).json({ error: 'Cannot demote or deactivate the last active superadmin.' });
            }
        }

        const changes = {};
        if (typeof fullName === 'string' && fullName !== target.fullName) { target.fullName = fullName; changes.fullName = fullName; }
        if (role && role !== target.role) { changes.roleFrom = target.role; changes.roleTo = role; target.role = role; }
        if (typeof isActive === 'boolean' && isActive !== target.isActive) { target.isActive = isActive; changes.isActive = isActive; }

        await target.save();
        if (Object.keys(changes).length > 0) {
            await audit(req, 'user.updated', target, changes);
        }
        res.json(target.toJSON());
    } catch (err) {
        logger.error(`users.update: ${err.message}`);
        res.status(500).json({ error: 'Internal server error.' });
    }
}

async function resetPassword(req, res) {
    try {
        const target = await User.findById(req.params.id);
        if (!target) return res.status(404).json({ error: 'User not found.' });

        // Optional explicit password — otherwise generate one
        let newPassword = req.body?.password;
        if (newPassword) {
            const policy = validatePassword(newPassword);
            if (!policy.valid) {
                return res.status(400).json({ error: 'Password does not meet policy.', errors: policy.errors, policy: describePolicy() });
            }
        } else {
            newPassword = generateTempPassword();
        }

        await target.setPassword(newPassword);
        target.mustChangePassword = true;   // ← target is forced to rotate on next login
        await target.save();

        await audit(req, 'user.reset_password', target, { generated: !req.body?.password });
        res.json({
            message: 'Password reset. User must change password on next login.',
            // Return the temp password ONLY in the response — never stored in audit log
            temporaryPassword: newPassword,
        });
    } catch (err) {
        logger.error(`users.resetPassword: ${err.message}`);
        res.status(500).json({ error: 'Internal server error.' });
    }
}

async function unlock(req, res) {
    try {
        const target = await User.findById(req.params.id);
        if (!target) return res.status(404).json({ error: 'User not found.' });
        target.failedLoginCount = 0;
        target.lockedUntil = null;
        await target.save();
        await audit(req, 'user.unlocked', target, {});
        res.json({ message: 'Account unlocked.', user: target.toJSON() });
    } catch (err) {
        logger.error(`users.unlock: ${err.message}`);
        res.status(500).json({ error: 'Internal server error.' });
    }
}

async function remove(req, res) {
    try {
        const target = await User.findById(req.params.id);
        if (!target) return res.status(404).json({ error: 'User not found.' });

        const isSelf = String(target._id) === String(req.user._id);
        if (isSelf) return res.status(400).json({ error: 'You cannot delete yourself.' });

        if (target.role === 'superadmin') {
            const otherSuperadmins = await User.countDocuments({
                _id: { $ne: target._id }, role: 'superadmin', isActive: true,
            });
            if (otherSuperadmins === 0) {
                return res.status(400).json({ error: 'Cannot delete the last active superadmin.' });
            }
        }

        // Soft delete — preserves audit trail
        target.isActive = false;
        await target.save();
        await audit(req, 'user.deleted', target, { softDelete: true });
        res.json({ message: 'User deactivated.', user: target.toJSON() });
    } catch (err) {
        logger.error(`users.remove: ${err.message}`);
        res.status(500).json({ error: 'Internal server error.' });
    }
}

async function listAudit(req, res) {
    try {
        const { userId, limit = 100 } = req.query;
        const filter = {};
        if (userId) {
            filter.$or = [{ actorId: userId }, { targetId: userId }];
        }
        const logs = await UserAuditLog.find(filter)
            .sort({ timestamp: -1 })
            .limit(Math.min(parseInt(limit, 10) || 100, 500))
            .lean();
        res.json(logs);
    } catch (err) {
        logger.error(`users.listAudit: ${err.message}`);
        res.status(500).json({ error: 'Internal server error.' });
    }
}

async function policy(req, res) {
    res.json({ policy: describePolicy() });
}

module.exports = {
    list,
    getById,
    create,
    update,
    resetPassword,
    unlock,
    remove,
    listAudit,
    policy,
    ROLES,
};
