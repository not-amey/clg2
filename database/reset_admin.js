const bcrypt = require('bcryptjs');
const supabase = require('./db');

async function resetAdmin() {
    console.log('[Reset] Resetting admin account credentials in Supabase...');

    const newPassword = 'admin@123456';
    const saltRounds = 10;
    const password_hash = await bcrypt.hash(newPassword, saltRounds);

    const { data, error } = await supabase
        .from('admins')
        .update({
            password_hash,
            failed_login_attempts: 0,
            lock_until: null,
            status: 'active',
            two_factor_enabled: 0
        })
        .eq('username', 'admin')
        .select();

    if (error) {
        console.error('❌ Failed to update admin in Supabase:', error);
        process.exit(1);
    }

    console.log('✅ Admin credentials updated successfully:', data);

    // Verify
    const { data: adminRows } = await supabase
        .from('admins')
        .select('*')
        .eq('username', 'admin')
        .limit(1);

    if (adminRows && adminRows.length > 0) {
        const storedHash = adminRows[0].password_hash;
        const matchesLower = await bcrypt.compare('admin@123456', storedHash);
        const matchesUpper = await bcrypt.compare('Admin@123456', storedHash);
        console.log('[Verification] admin@123456 matches stored hash:', matchesLower);
        console.log('[Verification] Admin@123456 matches stored hash:', matchesUpper);
    }
}

resetAdmin().catch(console.error);
