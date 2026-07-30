/**
 * passwordPolicy.js — Single source of truth for password complexity rules.
 *
 * Rules (configurable via env, sensible defaults):
 *   - Min length 10 (LICENSE_SERVER_PWD_MIN_LENGTH)
 *   - At least one uppercase, one lowercase, one digit
 *   - At least one symbol from a curated safe set
 *   - Not in the most-common-100 list (cheap stopgap before HIBP/Pwned)
 *
 * Exports:
 *   validatePassword(plain)       → { valid: bool, errors: string[] }
 *   describePolicy()              → human-readable rule list (for UI)
 */

const COMMON_BAD = new Set([
    'password', 'password1', 'password123', 'admin', 'admin123', 'admin@123',
    'letmein', 'welcome', 'welcome1', 'qwerty', 'qwerty123', '12345678', '1234567890',
    'iloveyou', 'monkey', 'dragon', 'football', 'sunshine', 'master', 'princess',
    'ancorh', 'ancorh123', 'license', 'license123', 'changeme', 'changeme1',
]);

const MIN_LEN = parseInt(process.env.LICENSE_SERVER_PWD_MIN_LENGTH, 10) || 10;
const SYMBOL_REGEX = /[!@#$%^&*()_\-+=[\]{};:'",.<>/?\\|`~]/;

function validatePassword(plain) {
    const errors = [];
    if (typeof plain !== 'string' || plain.length < MIN_LEN) {
        errors.push(`Must be at least ${MIN_LEN} characters.`);
    }
    if (typeof plain === 'string') {
        if (!/[A-Z]/.test(plain)) errors.push('Must contain at least one uppercase letter.');
        if (!/[a-z]/.test(plain)) errors.push('Must contain at least one lowercase letter.');
        if (!/[0-9]/.test(plain)) errors.push('Must contain at least one digit.');
        if (!SYMBOL_REGEX.test(plain)) errors.push('Must contain at least one symbol.');
        if (COMMON_BAD.has(plain.toLowerCase())) errors.push('Password is too common — pick something less guessable.');
        if (/^(.)\1+$/.test(plain)) errors.push('Password cannot be a single repeated character.');
    }
    return { valid: errors.length === 0, errors };
}

function describePolicy() {
    return [
        `At least ${MIN_LEN} characters`,
        'At least one uppercase letter (A–Z)',
        'At least one lowercase letter (a–z)',
        'At least one digit (0–9)',
        'At least one symbol (!@#$% etc.)',
        'Not in the common-password list',
    ];
}

module.exports = { validatePassword, describePolicy, MIN_LEN };
