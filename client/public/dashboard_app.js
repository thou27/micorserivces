const BASE = ''; // gateway
const token = localStorage.getItem('token');
if (!token) location.href = '/'; // guard: not logged in

// show whoami
const who = localStorage.getItem('whoami') || 'user';
document.getElementById('whoami').textContent = `Logged in as: ${who}`;

// logout
document.getElementById('logoutBtn')?.addEventListener('click', () => {
  localStorage.removeItem('token');
  localStorage.removeItem('whoami');
  location.href = '/';
});

function authHeaders(extra = {}) {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...extra
  };
}
function lbHeader() {
  const v = document.getElementById('globalLb')?.value;
  return v ? { 'X-LB-Strategy': v } : {};
}

/* STOCKS */
document.getElementById('stocksForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = document.getElementById('symbolA').value.trim();
  const b = document.getElementById('symbolB').value.trim();
  const res = await fetch(`/stocks?symbolA=${encodeURIComponent(a)}&symbolB=${encodeURIComponent(b)}`, {
    headers: authHeaders(lbHeader())
  });
  const data = await res.json().catch(() => ({}));
  document.getElementById('stocksOut').textContent = JSON.stringify(data, null, 2);
});

/* WEATHER */
document.getElementById('weatherForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const city = document.getElementById('weatherCity').value.trim() || 'Toronto';
  const res = await fetch(`/weather?city=${encodeURIComponent(city)}`, {
    headers: authHeaders(lbHeader())
  });
  const data = await res.json().catch(() => ({}));
  document.getElementById('weatherOut').textContent = JSON.stringify(data, null, 2);
});

/* USER create */
document.getElementById('createUserForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('newUserName').value.trim();
  const email = document.getElementById('newUserEmail').value.trim();
  const password = document.getElementById('newUserPassword').value.trim();
  if (!name || !email || !password) return alert('All fields are required.');
  const res = await fetch('/user', {
    method: 'POST',
    headers: authHeaders(lbHeader()),
    body: JSON.stringify({ name, email, password })
  });
  const data = await res.json().catch(() => ({}));
  document.getElementById('userOut').textContent = JSON.stringify(data, null, 2);
});

/* USER get by id */
document.getElementById('getUserForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('getUserId').value.trim();
  if (!id) return alert('User ID required.');
  const res = await fetch(`/user/${encodeURIComponent(id)}`, {
    headers: authHeaders(lbHeader())
  });
  const data = await res.json().catch(() => ({}));
  document.getElementById('userOut').textContent = JSON.stringify(data, null, 2);
});

// ---------- ECO TRAVEL INTEGRATION ----------
const ECO_KNOWN_INSTANCES = [
  'http://localhost:8501',
  // 'http://localhost:8502', // uncomment if running multiple
];

let ecoRegistrations = []; // [{id, url}]
let ecoHeartbeatTimer = null;

async function ecoRegisterAll() {
  const out = document.getElementById('ecoStatus');
  out.textContent = 'Registering eco-service instances...';

  const regs = [];
  for (const url of ECO_KNOWN_INSTANCES) {
    try {
      const r = await fetch('/registry/register', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ type: 'eco-service', url })
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.id) {
        regs.push({ id: data.id, url });
      }
    } catch {}
  }
  ecoRegistrations = regs;
  out.textContent = `Registered ${regs.length} eco-service instance(s).`;
}

async function ecoHeartbeatLoop() {
  if (ecoHeartbeatTimer) clearInterval(ecoHeartbeatTimer);
  const out = document.getElementById('ecoStatus');
  ecoHeartbeatTimer = setInterval(async () => {
    for (const { id } of ecoRegistrations) {
      try {
        await fetch('/registry/heartbeat', {
          method: 'POST',
          headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ type: 'eco-service', id })
        });
      } catch {}
    }
    if (ecoRegistrations.length) {
      out.textContent = `eco-service heartbeats OK (${ecoRegistrations.length} instance(s))`;
    }
  }, 5000);
}

async function ecoSelectAndLoad() {
  // pick LB for selection (ecoLb overrides global)
  const lbSel = document.getElementById('ecoLb')?.value || document.getElementById('globalLb')?.value || '';
  const headers = lbSel ? { 'X-LB-Strategy': lbSel } : {};

  // get token from localStorage
  const t = localStorage.getItem('token');
  if (!t) {
    alert('Session expired. Please login again.');
    location.href = '/';
    return;
  }

  try {
    const r = await fetch('/eco/select', { headers });
    const data = await r.json().catch(() => ({}));

    if (r.ok && data.url) {
      // build iframe URL with token (and lb hint, optional)
      const u = new URL(data.url);
      u.searchParams.set('token', t);
      if (lbSel) u.searchParams.set('lb', lbSel);

      // load iframe
      const iframe = document.getElementById('ecoFrame');
      iframe.src = u.toString();

      // status/debug
      document.getElementById('ecoStatus').textContent = `Eco app: ${u.origin} (lb=${lbSel || 'default'})`;
      console.log('Eco iframe URL:', u.toString());
    } else {
      document.getElementById('ecoStatus').textContent = 'No eco-service available';
      document.getElementById('ecoFrame').src = 'about:blank';
    }
  } catch (e) {
    document.getElementById('ecoStatus').textContent = 'Failed to select eco-service';
    document.getElementById('ecoFrame').src = 'about:blank';
  }
}


document.getElementById('ecoLb')?.addEventListener('change', ecoSelectAndLoad);

// Initialize after dashboard loads
(async function initEco() {
  await ecoRegisterAll();
  await ecoHeartbeatLoop();
  await ecoSelectAndLoad();
})();


/* REGISTRY snapshot via gateway passthrough */
document.getElementById('refreshReg')?.addEventListener('click', async () => {
  const res = await fetch('/registry/services');
  const data = await res.json().catch(() => ({}));
  document.getElementById('regOut').textContent = JSON.stringify(data, null, 2);
});

