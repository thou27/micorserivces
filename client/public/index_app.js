// client/public/index_app.js
function token() { return localStorage.getItem('token') || ''; }
function setToken(t) { if (t) localStorage.setItem('token', t); }

const $ = id => document.getElementById(id);

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = $('loginUser').value.trim();
  const password = $('loginPass').value.trim();
  const msg = $('loginMsg');
  msg.textContent = '';
  try {
    const r = await fetch('/auth', {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await r.json();
    if (r.ok && data.token) {
      setToken(data.token);
      msg.className = 'text-success';
      msg.textContent = 'Logged in.';
    } else {
      msg.className = 'text-danger';
      msg.textContent = data.error || 'Login failed';
    }
  } catch (err) {
    msg.className = 'text-danger';
    msg.textContent = err.message;
  }
});

$('regForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = $('regUser').value.trim();
  const password = $('regPass').value.trim();
  const msg = $('regMsg');
  msg.textContent = '';
  try {
    const r = await fetch('/register', {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await r.json();
    if (r.status === 201) {
      msg.className = 'text-success';
      msg.textContent = 'Registered! You can now log in.';
    } else {
      msg.className = 'text-danger';
      msg.textContent = data.error || 'Registration failed';
    }
  } catch (err) {
    msg.className = 'text-danger';
    msg.textContent = err.message;
  }
});

$('getStockForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = $('symbolA').value.trim();
  const b = $('symbolB').value.trim();
  const strategy = $('strategy').value;
  const msg = $('message');
  const table = $('table');
  msg.textContent = ''; table.style.display = 'none';

  if (!a || !b) { msg.textContent = 'Please enter both symbols.'; return; }

  try {
    const headers = {};
    const t = token();
    if (t) headers['Authorization'] = `Bearer ${t}`;
    if (strategy) headers['X-LB-Strategy'] = strategy;

    const r = await fetch(`/stocks?symbolA=${encodeURIComponent(a)}&symbolB=${encodeURIComponent(b)}`, { headers });
    const data = await r.json();

    if (!r.ok) {
      msg.className = 'text-danger';
      msg.textContent = data.error || 'Request failed';
      return;
    }

    $('aName').textContent = `${data.a.name} (${data.a.symbol})`;
    $('bName').textContent = `${data.b.name} (${data.b.symbol})`;
    $('aSect').textContent = data.a.sector;
    $('bSect').textContent = data.b.sector;
    $('aCap').textContent = data.a.marketCap;
    $('bCap').textContent = data.b.marketCap;
    $('aPrice').textContent = `$${data.a.price}`;
    $('bPrice').textContent = `$${data.b.price}`;
    $('aMargin').textContent = `${(data.a.margin * 100).toFixed(1)}%`;
    $('bMargin').textContent = Number.isFinite(data.b.margin)
  ? `${(data.b.margin * 100).toFixed(1)}%`
  : String(data.b.margin ?? '');
    $('servedBy').textContent = data.from;

    table.style.display = 'grid';
  } catch (err) {
    msg.className = 'text-danger';
    msg.textContent = err.message;
  }
});
