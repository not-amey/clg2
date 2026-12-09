const express = require('express');
const path = require('path');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const { apiLimiter } = require('./middleware/rateLimiter');
const { csrfProtection } = require('./middleware/csrf');
const { JWT_SECRET } = require('./middleware/auth');

// Import Routes
const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const studentRoutes = require('./routes/studentRoutes');
const facultyRoutes = require('./routes/facultyRoutes');
const courseRoutes = require('./routes/courseRoutes');
const noticeRoutes = require('./routes/noticeRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const logRoutes = require('./routes/logRoutes');
const adminRoutes = require('./routes/adminRoutes');
const settingsRoutes = require('./routes/settingsRoutes');

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 5000;

// Security Middlewares
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

app.use(cors({
    origin: true,
    credentials: true
}));

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
app.use(cookieParser(process.env.SESSION_SECRET || 'college_admin_session_cookie_secret_99411'));

// Apply General Rate Limiter to API routes
app.use('/api', apiLimiter);

// CSRF Cookie Middleware
app.use(csrfProtection);

function hasValidAdminCookie(req) {
    const token = req.cookies && req.cookies.admin_token;
    if (!token) return false;
    try {
        jwt.verify(token, JWT_SECRET);
        return true;
    } catch (e) {
        return false;
    }
}

// Redirect /<page>/admin (e.g. /principal.html/admin) to /admin/
app.get(/^\/(?!api\/).+\/admin\/?$/i, (req, res) => {
    return res.redirect('/admin/');
});

// Guard /admin dashboard HTML so unauthenticated requests redirect immediately
app.use('/admin', (req, res, next) => {
    const reqPath = req.path || '';
    const isPublicAdminAsset = reqPath === '/login.html' ||
        reqPath.startsWith('/css/') ||
        reqPath.startsWith('/js/');

    if (isPublicAdminAsset) {
        return next();
    }

    if ((reqPath === '/' || reqPath === '' || reqPath === '/index.html') && !hasValidAdminCookie(req)) {
        return res.redirect('/admin/login.html');
    }

    next();
});

// Serve Public Static Files
app.use(express.static(path.join(__dirname, 'public')));
app.use('/admin', express.static(path.join(__dirname, 'public/admin')));
app.use(express.static(__dirname));

// Register API Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/faculty', facultyRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/notices', noticeRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/admins', adminRoutes);
app.use('/api/settings', settingsRoutes);

// Health Check Endpoint
app.get('/api/health', (req, res) => {
    res.json({ status: 'UP', timestamp: new Date().toISOString() });
});

// Fallback for Admin SPA
app.get(/^\/admin\/.*/, (req, res) => {
    if (!hasValidAdminCookie(req)) {
        return res.redirect('/admin/login.html');
    }
    res.sendFile(path.join(__dirname, 'public/admin/index.html'));
});

// Global 404 Handler for API
app.use('/api', (req, res) => {
    res.status(404).json({ success: false, message: 'API route not found.' });
});

// Global Error Handler
app.use((err, req, res, next) => {
    console.error('[Unhandled Error]:', err.stack);
    const status = err.status || 500;
    res.status(status).json({
        success: false,
        message: err.message || 'Internal Server Error',
        errors: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
});

// Run server locally when executed directly
if (!process.env.VERCEL) {
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`=======================================================`);
        console.log(`🚀 College Secure Admin Server is running on port ${PORT}`);
        console.log(`🔗 Admin Portal URL : http://127.0.0.1:${PORT}/admin/login.html`);
        console.log(`=======================================================`);
    });
}

module.exports = app;
