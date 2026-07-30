/**
 * auth.js controller — login + change-password endpoints.
 *
 * login()
 *   Looks up the User by username, checks isActive + lockout, verifies bcrypt,
 *   records the result (incrementing failedLoginCount or clearing it on success).
 *   Returns the JWT and a `mustChangePassword` flag so the frontend can route
 *   the user to a forced password change screen.
 *
 * changePassword()
 *   Any authenticated user can change their own password (requires current
 *   password). When mustChangePassword=true, this is the ONLY endpoint they
 *   can call (gate enforced in auth middleware).
 *
 * Security notes:
 *   - Generic "Invalid credentials" message regardless of whether user exists
 *     or password was wrong (no user enumeration)
 *   - Lockout messaged after 5 fails (informational; doesn't leak existence)
 *   - Every password change writes an AuditLog entry
 */

const User = require('../models/User');
const UserAuditLog = require('../models/UserAuditLog');
const { generateAdminToken } = require('../middleware/auth');
const { validatePassword, describePolicy } = require('../services/passwordPolicy');
const logger = require('../services/logger');

const GENERIC_INVALID = 'Invalid credentials.';

function clientIP(req) {
    return req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket?.remoteAddress || null;
}

async function audit(req, action, details = {}) {
    try {
        await UserAuditLog.create({
            actorId:       req.user?._id || details.actorId,
            actorUsername: req.user?.username || details.actorUsername || details.username,
            targetId:      details.targetId || req.user?._id,
            targetUsername: details.targetUsername || req.user?.username,
            action,
            details,
            ip: clientIP(req),
            userAgent: req.headers['user-agent'],
        });
    } catch (err) {
        // Don't break the request flow if audit logging fails.
        logger.error(`[audit] write failed: ${err.message}`);
    }
}

async function login(req, res) {
    try {
        const { username, password } = req.body || {};
        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password are required.' });
        }

        const cleanUsername = String(username).trim().toLowerCase();
        const user = await User.findOne({ username: cleanUsername });

        // Generic message even when user not found — prevents enumeration.
        if (!user) {
            logger.info(`Login failure (no such user): ${cleanUsername}`);
            return res.status(401).json({ error: GENERIC_INVALID });
        }

        if (!user.isActive) {
            logger.info(`Login blocked (disabled): ${cleanUsername}`);
            return res.status(403).json({ error: 'Account is disabled. Contact your superadmin.' });
        }

        if (user.isLocked()) {
            const mins = user.minutesUntilUnlock();
            logger.info(`Login blocked (locked): ${cleanUsername}, ${mins}min remaining`);
            return res.status(423).json({
                error: `Account locked due to repeated failed attempts. Try again in ${mins} minute(s).`,
                locked: true,
                minutesUntilUnlock: mins,
            });
        }

        const valid = await user.verifyPassword(password);
        if (!valid) {
            await user.recordFailedLogin();
            const remaining = User.MAX_FAILED_ATTEMPTS - user.failedLoginCount;
            if (user.isLocked()) {
                return res.status(423).json({
                    error: `Account locked due to repeated failed attempts. Try again in ${User.LOCKOUT_MINUTES} minute(s).`,
                    locked: true,
                    minutesUntilUnlock: User.LOCKOUT_MINUTES,
                });
            }
            logger.info(`Login failure (bad password): ${cleanUsername}, ${remaining} attempt(s) remaining`);
            return res.status(401).json({ error: GENERIC_INVALID });
        }

        await user.recordSuccessfulLogin(clientIP(req));
        const token = generateAdminToken(user);

        await audit({ user, headers: req.headers, socket: req.socket }, 'auth.login.success', { username: user.username });

        logger.info(`Admin login successful: ${user.username} (role=${user.role})`);
        return res.json({
            message: 'Login successful.',
            token,
            mustChangePassword: !!user.mustChangePassword,
            user: {
                id: user._id,
                username: user.username,
                fullName: user.fullName,
                role: user.role,
            },
        });
    } catch (err) {
        logger.error(`Login error: ${err.message}`, { stack: err.stack });
        return res.status(500).json({ error: 'Internal server error.' });
    }
}

async function changePassword(req, res) {
    try {
        const { currentPassword, newPassword } = req.body || {};
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ error: 'currentPassword and newPassword are required.' });
        }

        const user = req.user; // populated by authenticate middleware

        const valid = await user.verifyPassword(currentPassword);
        if (!valid) {
            await audit(req, 'auth.change_password.failure', { reason: 'wrong_current_password' });
            return res.status(401).json({ error: 'Current password is incorrect.' });
        }

        // Enforce policy
        const policy = validatePassword(newPassword);
        if (!policy.valid) {
            return res.status(400).json({
                error: 'New password does not meet policy.',
                errors: policy.errors,
                policy: describePolicy(),
            });
        }

        // Prevent re-use of the immediately-previous password
        const sameAsOld = await user.verifyPassword(newPassword);
        if (sameAsOld) {
            return res.status(400).json({ error: 'New password must differ from current password.' });
        }

        await user.setPassword(newPassword);
        await user.save();
        await audit(req, 'auth.change_password.success', {});

        // Issue a fresh token because old ones become invalid after rotation.
        const token = generateAdminToken(user);
        return res.json({
            message: 'Password changed successfully.',
            token,
            user: {
                id: user._id,
                username: user.username,
                fullName: user.fullName,
                role: user.role,
            },
        });
    } catch (err) {
        logger.error(`changePassword error: ${err.message}`, { stack: err.stack });
        return res.status(500).json({ error: 'Internal server error.' });
    }
}

async function me(req, res) {
    return res.json({
        id: req.user._id,
        username: req.user.username,
        fullName: req.user.fullName,
        role: req.user.role,
        isActive: req.user.isActive,
        mustChangePassword: !!req.user.mustChangePassword,
        lastLoginAt: req.user.lastLoginAt,
    });
}

module.exports = { login, changePassword, me };
