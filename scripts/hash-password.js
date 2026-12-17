// Usage: node scripts/hash-password.js "your-admin-password"
// Prints a bcrypt hash. Paste it into ADMIN_PASSWORD_HASH (wrap it in single quotes in .env).
const bcrypt = require('bcryptjs');

const password = process.argv[2];
if (!password || password.length < 8) {
  console.error('Usage: node scripts/hash-password.js "password-with-8-or-more-characters"');
  process.exit(1);
}
console.log(bcrypt.hashSync(password, 10));
