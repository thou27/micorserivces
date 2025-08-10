// services/auth-service/login/index.js
const express = require('express');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid'); // still handy if you later want IDs
const fetch = require('node-fetch');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5005;
const REGISTRY_URL = process.env.REGISTRY_URL || 'http://localhost:3000';
const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://localhost:5004';
const NOTIFICATION_URL = process.env.NOTIFICATION_URL || 'http://localhost:5006/notify';
const JWT_SECRET = process.env.JWT_SECRET || 'supersecret';

const SERVICE_TYPE = 'auth-service';
let SERVICE_ID = null;

/**
 * Store users in-memory, keyed by canonical username (lowercase, trimmed).
 * Value keeps the original username for display + password.
 */
const users = new Map(); // Map<unameKey, { username, password }>

// Seed (example)
(function seed() {
  const add = (u, p) => {
    const uname = String(u).trim();
    const key = uname.toLowerCase();
    users.set(key, { username: uname, password: p });
  };
  add('alice', 'pass123');
  add('bob', 'secure456');
})();

/** Canonicalize a username for uniqueness + hashing */
function canon(uname) {
  return String(uname || '').trim().toLowerCase();
}

/** Basic username validation (adjust to your needs) */
function validateUsername(uname) {
  if (!uname || typeof uname !== 'string') return 'Username is required';
  const u = uname.trim();
  if (u.length < 3 || u.length > 32) return 'Username must be 3–32 characters';
  if (!/^[a-zA-Z0-9_.-]+$/.test(u)) return 'Only letters, numbers, _ . - allowed';
  const reserved = new Set(['admin', 'root', 'system']);
  if (reserved.has(u.toLowerCase())) return 'Username not allowed';
  return null;
}

// ---- Auth endpoints ----

// Login (JWT has username + usernameCanonical)
app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const err = validateUsername(username);
  if (err) return res.status(400).json({ error: err });
  if (!password) return res.status(400).json({ error: 'Password required' });

  const key = canon(username);
  const record = users.get(key);
  if (!record || record.password !== password) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = jwt.sign(
    { username: record.username, usernameCanonical: key },
    JWT_SECRET,
    { expiresIn: '1m' }
  );
  return res.json({ token });
});

// Register (enforce uniqueness on canonical form)
app.post('/register', async (req, res) => {
  const { username, password } = req.body || {};
  const err = validateUsername(username) || (!password && 'Password required');
  if (err) return res.status(400).json({ error: err });

  const uname = username.trim();
  const key = canon(uname);

  if (users.has(key)) {
    return res.status(409).json({ error: 'User already exists' });
  }

  // 1) Save user in auth store
  users.set(key, { username: uname, password });

  // 2) Create user profile in user-service (requires JWT)
  try {
    const serviceToken = jwt.sign(
      { username: 'auth-service', role: 'service' },
      JWT_SECRET,
      { expiresIn: '5m' }
    );

    const profileRes = await fetch(`${USER_SERVICE_URL}/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${serviceToken}`,
      },
      body: JSON.stringify({
        name: uname,
        email: `${uname}@example.com`,
        password,
      }),
    });

    if (!profileRes.ok) {
      const errText = await profileRes.text().catch(() => '');
      console.error('Create profile failed:', profileRes.status, errText);
      return res.status(502).json({ error: 'Failed to create user profile' });
    }
  } catch (e) {
    console.error('Failed to create user profile:', e.message);
    return res.status(500).json({ error: 'Failed to create user profile' });
  }

  // 3) Best-effort notification
  try {
    await fetch(NOTIFICATION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: `${uname}@example.com`,
        type: 'email',
        message: `Welcome ${uname}! Your account has been created.`,
      }),
    });
  } catch (e) {
    console.warn('Notification send failed:', e.message);
  }

  return res.status(201).json({ message: 'User registered and profile created' });
});

// ---- Registry + heartbeat ----
app.listen(PORT, async () => {
  console.log(`auth-service running at http://localhost:${PORT}`);

  try {
    const r = await fetch(`${REGISTRY_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: SERVICE_TYPE, url: `http://localhost:${PORT}` }),
    });
    const data = await r.json();
    SERVICE_ID = data.id;
    console.log(`Registered with ID: ${SERVICE_ID}`);
  } catch (err) {
    console.error('Registration failed:', err.message);
  }

  setInterval(() => {
    if (!SERVICE_ID) return;
    fetch(`${REGISTRY_URL}/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: SERVICE_TYPE, id: SERVICE_ID }),
    })
      .then(res => res.json())
      .then(data => console.log('Heartbeat acknowledged:', data.message || data.error))
      .catch(err => console.error('Heartbeat failed:', err.message));
  }, 5000);
});
