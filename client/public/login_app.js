const BASE = ''; // same origin (gateway at http://localhost:4000)

(function redirectIfAlreadyAuthed() {
  const token = localStorage.getItem('token');
  if (token) location.href = '/dashboard.html';
})();

document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value.trim();
  const errBox = document.getElementById('login-error');
  errBox.textContent = '';

  const res = await fetch(`${BASE}/auth`, {
    method: 'POST',
    headers: { 'Content-Type':'application/json' },
    body: JSON.stringify({ username, password })
  });

  const data = await res.json().catch(() => ({}));
  if (res.ok && data.token) {
    localStorage.setItem('token', data.token);
    // save a friendly name for header display
    try {
      const payload = JSON.parse(atob(data.token.split('.')[1]));
      const name = payload.username || payload.usernameCanonical || username;
      localStorage.setItem('whoami', name);
    } catch { localStorage.setItem('whoami', username); }
    location.href = '/dashboard.html';
  } else {
    errBox.textContent = data.error || 'Login failed';
  }
});

document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value.trim();
  const msg = document.getElementById('reg-message');
  msg.textContent = '';

  const res = await fetch(`${BASE}/register`, {
    method: 'POST',
    headers: { 'Content-Type':'application/json' },
    body: JSON.stringify({ username, password })
  });

  const data = await res.json().catch(() => ({}));
  msg.style.color = res.ok ? 'green' : 'red';
  msg.textContent = res.ok ? 'User registered! You can now log in.' : (data.error || 'Registration failed');
});
