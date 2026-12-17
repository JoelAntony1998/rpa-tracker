// Helpers shared by all pages.

// Calls the API and returns the JSON body, or throws an Error with the server's message.
async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Session expired: go back to the login page
    if (res.status === 401 && !url.startsWith('/api/auth/')) location.href = '/';
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

// Escapes text before putting it into HTML
function esc(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
}

// Shows a success or error message in the element with the given id
function showMsg(id, text, isError = false) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.className = `msg ${isError ? 'error' : 'success'}`;
}

// 12 -> "12", 2.5 -> "2.5", 3.25 -> "3.25"
function formatHours(value) {
  return Number(value || 0).toFixed(2).replace(/\.?0+$/, '');
}

async function logout() {
  try {
    await api('POST', '/api/auth/logout');
    location.href = '/';
  } catch (err) {
    alert(err.message);
  }
}
