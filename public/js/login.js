// Login page: sends admins to /admin and developers to /dev.
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const { user } = await api('POST', '/api/auth/login', {
      username: fd.get('username'),
      password: fd.get('password'),
    });
    location.href = user.role === 'admin' ? '/admin' : '/dev';
  } catch (err) {
    showMsg('msg', err.message, true);
  }
});
