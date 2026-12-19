const supabase = require('../database/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { invalidateAdminCache, JWT_SECRET } = require('../middleware/auth');
const { logAudit } = require('../utils/auditLogger');
const { success, error } = require('../utils/response');

/**
 * List all admin users (Super Admin only)
 */
async function getAll(req, res) {
    try {
        const { data: admins, error: dbErr } = await supabase
            .from('admins')
            .select('id, username, email, full_name, role, status, two_factor_enabled, last_login, created_at')
            .order('id', { ascending: true });

        if (dbErr) throw dbErr;

        return success(res, admins || []);
    } catch (err) {
        console.error('[Admin GetAll Error]:', err);
        return error(res, 'Failed to fetch admin users.', 500);
    }
}

/**
 * Create a new Admin user (Super Admin only)
 */
async function create(req, res) {
    try {
        const { username, email, password, full_name, role } = req.body;

        if (!['super_admin', 'faculty_admin', 'staff_admin'].includes(role)) {
            return error(res, 'Invalid role specified.', 400);
        }

        const { data: existing } = await supabase
            .from('admins')
            .select('id')
            .or(`username.eq.${username},email.eq.${email}`)
            .limit(1);

        if (existing && existing.length > 0) {
            return error(res, 'Admin with this username or email already exists.', 400);
        }

        const password_hash = await bcrypt.hash(password, 12);

        let { data: inserted, error: insertErr } = await supabase
            .from('admins')
            .insert({ username, email, password_hash, full_name, role })
            .select('id')
            .single();

        // Recover gracefully if PostgreSQL identity sequence is behind existing seeded IDs
        if (insertErr && insertErr.code === '23505' && (insertErr.message || '').includes('admins_pkey')) {
            const { data: maxRow } = await supabase
                .from('admins')
                .select('id')
                .order('id', { ascending: false })
                .limit(1)
                .single();
            const nextId = (maxRow?.id || 0) + 1;
            const retryRes = await supabase
                .from('admins')
                .insert({ id: nextId, username, email, password_hash, full_name, role })
                .select('id')
                .single();
            inserted = retryRes.data;
            insertErr = retryRes.error;
        }

        if (insertErr) throw insertErr;

        await logAudit({
            adminId: req.user.id,
            adminUsername: req.user.username,
            action: 'CREATE_ADMIN_USER',
            entityType: 'ADMIN',
            entityId: inserted.id,
            details: `Created admin user ${username} (${role})`,
            req
        });

        return success(res, { id: inserted.id }, 'Admin user created successfully.', 201);
    } catch (err) {
        console.error('[Admin Create Error]:', err);
        return error(res, 'Failed to create admin user.', 500);
    }
}

/**
 * Update Admin User details (Super Admin only)
 */
async function update(req, res) {
    try {
        const adminId = parseInt(req.params.id, 10);
        const username = (req.body.username || '').trim();
        const email = (req.body.email || '').trim();
        const full_name = (req.body.full_name || '').trim();
        const role = (req.body.role || '').trim();
        const password = req.body.password || '';

        if (!username || !email || !full_name || !role) {
            return error(res, 'Username, full name, email, and role are required.', 400);
        }

        if (!['super_admin', 'faculty_admin', 'staff_admin'].includes(role)) {
            return error(res, 'Invalid role specified.', 400);
        }

        if (adminId === req.user.id && role !== 'super_admin') {
            return error(res, 'You cannot remove your own Super Admin role.', 400);
        }

        const { data: targetAdmin } = await supabase
            .from('admins')
            .select('id, username')
            .eq('id', adminId)
            .single();

        if (!targetAdmin) {
            return error(res, 'Admin user not found.', 404);
        }

        // Ensure username & email are unique across other admin accounts
        const { data: duplicate } = await supabase
            .from('admins')
            .select('id')
            .neq('id', adminId)
            .or(`username.eq.${username},email.eq.${email}`)
            .limit(1);

        if (duplicate && duplicate.length > 0) {
            return error(res, 'Another admin with this username or email already exists.', 400);
        }

        const updates = {
            username,
            email,
            full_name,
            role,
            updated_at: new Date().toISOString()
        };

        if (password) {
            if (password.length < 8) {
                return error(res, 'Password must be at least 8 characters long.', 400);
            }
            updates.password_hash = await bcrypt.hash(password, 12);
        }

        const { error: updateErr } = await supabase
            .from('admins')
            .update(updates)
            .eq('id', adminId);

        if (updateErr) throw updateErr;
        invalidateAdminCache(adminId);

        await logAudit({
            adminId: req.user.id,
            adminUsername: req.user.username,
            action: 'UPDATE_ADMIN_USER',
            entityType: 'ADMIN',
            entityId: adminId,
            details: `Updated admin account ${username} (${role})${password ? ' with password reset' : ''}`,
            req
        });

        return success(res, null, 'Admin account updated successfully.');
    } catch (err) {
        console.error('[Admin Update Error]:', err);
        return error(res, 'Failed to update admin account.', 500);
    }
}

/**
 * Toggle Admin Status (Active / Disabled)
 */
async function updateStatus(req, res) {
    try {
        const adminId = req.params.id;
        const { status } = req.body;

        if (parseInt(adminId, 10) === req.user.id) {
            return error(res, 'You cannot disable your own admin account.', 400);
        }

        if (!['active', 'disabled'].includes(status)) {
            return error(res, 'Invalid status.', 400);
        }

        const { data: targetAdmin } = await supabase.from('admins').select('username').eq('id', adminId).single();
        if (!targetAdmin) {
            return error(res, 'Admin user not found.', 404);
        }

        const { error: updateErr } = await supabase.from('admins').update({ status }).eq('id', adminId);
        if (updateErr) throw updateErr;
        invalidateAdminCache(adminId);

        await logAudit({
            adminId: req.user.id,
            adminUsername: req.user.username,
            action: 'UPDATE_ADMIN_STATUS',
            entityType: 'ADMIN',
            entityId: adminId,
            details: `Changed status of ${targetAdmin.username} to ${status}`,
            req
        });

        return success(res, null, `Admin account status updated to ${status}.`);
    } catch (err) {
        console.error('[Admin Update Status Error]:', err);
        return error(res, 'Failed to update admin status.', 500);
    }
}

/**
 * Delete Admin User
 */
async function remove(req, res) {
    try {
        const adminId = req.params.id;

        if (parseInt(adminId, 10) === req.user.id) {
            return error(res, 'You cannot delete your own admin account.', 400);
        }

        const { data: targetAdmin } = await supabase.from('admins').select('username').eq('id', adminId).single();
        if (!targetAdmin) {
            return error(res, 'Admin user not found.', 404);
        }

        const { error: delErr } = await supabase.from('admins').delete().eq('id', adminId);
        if (delErr) throw delErr;
        invalidateAdminCache(adminId);

        await logAudit({
            adminId: req.user.id,
            adminUsername: req.user.username,
            action: 'DELETE_ADMIN_USER',
            entityType: 'ADMIN',
            entityId: adminId,
            details: `Deleted admin account ${targetAdmin.username}`,
            req
        });

        return success(res, null, 'Admin user deleted successfully.');
    } catch (err) {
        console.error('[Admin Delete Error]:', err);
        return error(res, 'Failed to delete admin user.', 500);
    }
}

/**
 * Generate a signed simple math challenge for Danger Zone actions (Super Admin only)
 */
async function getDangerChallenge(req, res) {
    try {
        const useSubtraction = crypto.randomInt(0, 2) === 1;
        let a = crypto.randomInt(5, 21);
        let b = crypto.randomInt(2, 16);
        let op = '+';
        let answer = a + b;

        if (useSubtraction) {
            if (a < b) {
                const tmp = a;
                a = b;
                b = tmp;
            }
            op = '-';
            answer = a - b;
        }

        const challengeToken = jwt.sign(
            {
                purpose: 'danger_zone_drop_db',
                adminId: req.user.id,
                answer,
                nonce: crypto.randomBytes(8).toString('hex')
            },
            JWT_SECRET,
            { expiresIn: '10m' }
        );

        return success(res, {
            question: `${a} ${op} ${b}`,
            challengeToken
        });
    } catch (err) {
        console.error('[Danger Challenge Error]:', err);
        return error(res, 'Failed to generate verification question.', 500);
    }
}

const ALLOWED_DROP_TABLES = [
    { key: 'students', label: 'Students' },
    { key: 'faculty', label: 'Faculty' },
    { key: 'courses', label: 'Courses' },
    { key: 'notices', label: 'Notices' },
    { key: 'applications', label: 'Admissions Applications' },
    { key: 'password_resets', label: 'Password Resets' },
    { key: 'audit_logs', label: 'Security Audit Logs' }
];

// FK-safe deletion order
const DROP_EXECUTION_ORDER = [
    'courses',
    'students',
    'faculty',
    'notices',
    'applications',
    'password_resets',
    'audit_logs'
];

/**
 * Drop / wipe selected database tables (Super Admin only)
 * Preserves admins, departments, site_settings, and any unselected tables.
 */
async function dropDatabase(req, res) {
    try {
        const { targets, confirmBox1, confirmBox2, mathAnswer, challengeToken } = req.body || {};

        if (!Array.isArray(targets) || targets.length === 0) {
            return error(res, 'Please select at least one table/section to drop.', 400);
        }

        const allowedKeys = new Set(ALLOWED_DROP_TABLES.map(t => t.key));
        const requestedSet = new Set();
        for (const t of targets) {
            const key = String(t || '').trim();
            if (!allowedKeys.has(key)) {
                return error(res, `Invalid drop target specified: ${key}`, 400);
            }
            requestedSet.add(key);
        }

        if (confirmBox1 !== true || confirmBox2 !== true) {
            return error(res, 'Both confirmation boxes must be checked before dropping data.', 400);
        }

        if (!challengeToken || mathAnswer === undefined || mathAnswer === null || String(mathAnswer).trim() === '') {
            return error(res, 'Please solve the math verification question.', 400);
        }

        let decoded;
        try {
            decoded = jwt.verify(challengeToken, JWT_SECRET);
        } catch (tokenErr) {
            return error(res, 'Math challenge expired. Please refresh and try again.', 400);
        }

        if (decoded.purpose !== 'danger_zone_drop_db' || decoded.adminId !== req.user.id) {
            return error(res, 'Invalid verification challenge for this admin session.', 403);
        }

        const parsedAnswer = Number(String(mathAnswer).trim());
        if (!Number.isFinite(parsedAnswer) || parsedAnswer !== decoded.answer) {
            return error(res, 'Incorrect math answer. No data was dropped.', 400);
        }

        const orderedTargets = DROP_EXECUTION_ORDER.filter(t => requestedSet.has(t));
        const clearedTables = [];

        for (const table of orderedTargets) {
            const { error: delErr } = await supabase
                .from(table)
                .delete()
                .not('id', 'is', null);

            if (delErr) {
                throw new Error(`Failed clearing table "${table}": ${delErr.message}`);
            }
            clearedTables.push(table);
        }

        const labelMap = Object.fromEntries(ALLOWED_DROP_TABLES.map(t => [t.key, t.label]));
        const clearedLabels = clearedTables.map(t => labelMap[t] || t);

        await logAudit({
            adminId: req.user.id,
            adminUsername: req.user.username,
            action: 'DROP_DATABASE',
            entityType: 'DATABASE',
            entityId: null,
            details: `Super Admin dropped selected table(s): ${clearedTables.join(', ')}`,
            req
        });

        return success(
            res,
            { clearedTables, clearedLabels },
            `Successfully dropped: ${clearedLabels.join(', ')}.`
        );
    } catch (err) {
        console.error('[Drop Database Error]:', err);
        return error(res, 'Failed to drop selected database records.', 500);
    }
}

module.exports = { getAll, create, update, updateStatus, remove, getDangerChallenge, dropDatabase };
