// Entry point: security headers, sessions, routes, and loading data from GitHub.
require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const store = require('./src/store');
const { requireApi, requirePage } = require('./src/auth');
const authRoutes = require('./src/routes/auth');
const adminRoutes = require('./src/routes/admin');
const developerRoutes = require('./src/routes/developer');

const isProd = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT || 3000;

if (isProd && !process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET must be set in production');
}

const app = express();

// Render runs the app behind a proxy, so trust it for secure cookies
if (isProd) app.set('trust proxy', 1);

app.use(helmet());
app.use(express.json({ limit: '100kb' }));
app.use(
  session({
    name: 'rpa.sid',
    secret: process.env.SESSION_SECRET || 'local-dev-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      maxAge: 12 * 60 * 60 * 1000, // 12 hours
    },
  })
);

// Protected pages live in /private (not /public), so they are only reachable through these guards
const privateDir = path.join(__dirname, 'private');
app.get('/admin', requirePage('admin'), (req, res) => res.sendFile(path.join(privateDir, 'admin.html')));
app.get('/dev', requirePage('developer'), (req, res) => res.sendFile(path.join(privateDir, 'dev.html')));

// Public files: login page, CSS, and browser JavaScript
app.use(express.static(path.join(__dirname, 'public')));

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', requireApi('admin'), adminRoutes);
app.use('/api/developer', requireApi('developer'), developerRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// Central error handler: hide internal details for unexpected (500) errors
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: status >= 500 ? 'Something went wrong. Please try again.' : err.message,
  });
});

(async () => {
  await store.init(); // load db.json from GitHub before accepting traffic
  app.listen(PORT, () => console.log(`RPA Tracker running on port ${PORT}`));
})().catch((err) => {
  console.error('Startup failed:', err.message);
  process.exit(1);
});
