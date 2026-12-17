// Middleware that checks the logged-in user's role.

// For API calls: respond with JSON errors
function requireApi(role) {
  return (req, res, next) => {
    const user = req.session && req.session.user;
    if (!user) return res.status(401).json({ error: 'Please log in.' });
    if (user.role !== role) return res.status(403).json({ error: 'You are not allowed to do this.' });
    next();
  };
}

// For HTML pages: send the user back to the login page
function requirePage(role) {
  return (req, res, next) => {
    const user = req.session && req.session.user;
    if (!user || user.role !== role) return res.redirect('/');
    next();
  };
}

module.exports = { requireApi, requirePage };
