// Login, session check, and logout.
const express = require('express');
const bcrypt = require('bcryptjs');
const store = require('../store');
const { httpError } = require('../errors');

const router = express.Router();

// Admin logs in with ADMIN_USERNAME. Developers log in with their email.
router.post('/login', async (req, res, next) => {
  try {
    const identifier = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!identifier || !password) throw httpError(400, 'Enter your username or email and password.');

    let user;
    if (identifier === process.env.ADMIN_USERNAME) {
      if (!process.env.ADMIN_PASSWORD_HASH) throw httpError(500, 'Admin password is not configured.');
      const ok = await bcrypt.compare(password, process.env.ADMIN_PASSWORD_HASH);
      if (!ok) throw httpError(401, 'Invalid username or password.');
      user = { role: 'admin', name: 'Admin' };
    } else {
      const dev = store.read().developers.find((d) => d.email === identifier.toLowerCase());
      const ok = dev ? await bcrypt.compare(password, dev.passwordHash) : false;
      if (!ok) throw httpError(401, 'Invalid username or password.');
      if (!dev.active) throw httpError(403, 'This account is deactivated. Contact the admin.');
      user = { role: 'developer', id: dev.id, name: dev.name };
    }

    // New session ID on every login, to prevent session fixation
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.user = user;
      req.session.hoursSubmitted = false;
      res.json({ user });
    });
  } catch (err) {
    next(err);
  }
});

// Lets the front end find out who is logged in
router.get('/me', (req, res) => {
  res.json({ user: req.session?.user || null });
});

router.post('/logout', (req, res, next) => {
  const user = req.session?.user;
  if (!user) return res.json({ ok: true });

  // Developers must save their hours for this session before logging out
  if (user.role === 'developer' && !req.session.hoursSubmitted) {
    return res.status(400).json({ error: 'Save your hours for this session before logging out.' });
  }

  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('rpa.sid');
    res.json({ ok: true });
  });
});

module.exports = router;
