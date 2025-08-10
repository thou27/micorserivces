// services/stocks-service/index.js
const express = require('express');
const fetch = require('node-fetch');
const jwt = require('jsonwebtoken');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 5010;
const REGISTRY_URL = process.env.REGISTRY_URL || 'http://localhost:3000';
const JWT_SECRET = process.env.JWT_SECRET || 'supersecret';
let SERVICE_ID = null;

// super tiny in-memory dataset
const DB = {
  AAPL: { name: 'Apple Inc.', sector: 'Technology', marketCap: '3.2T', price: 240.13, margin: 0.26 },
  MSFT: { name: 'Microsoft Corporation', sector: 'Technology', marketCap: '3.5T', price: 455.22, margin: 0.35 },
  TSLA: { name: 'Tesla, Inc.', sector: 'Automotive', marketCap: '780B', price: 245.11, margin: 0.09 },
  NVDA: { name: 'NVIDIA Corporation', sector: 'Semiconductors', marketCap: '3.0T', price: 118.44, margin: 0.56 },
};

// JWT middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Missing token' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
}

// GET /compare?symbolA=XXX&symbolB=YYY
app.get('/compare', authenticateToken, (req, res) => {
  const a = String(req.query.symbolA || '').trim().toUpperCase();
  const b = String(req.query.symbolB || '').trim().toUpperCase();
  if (!a || !b) return res.status(400).json({ error: 'symbolA and symbolB are required' });

  const A = DB[a], B = DB[b];
  if (!A || !B) return res.status(404).json({ error: 'One or both symbols not found', missing: { a: !A, b: !B } });

  res.json({
    user: req.user.username,
    a: { symbol: a, ...A },
    b: { symbol: b, ...B },
    from: `port ${PORT}`
  });
});

// Register + heartbeat
const { v4: uuidv4 } = require('uuid');
async function register() {
  try {
    const r = await fetch(`${REGISTRY_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ type: 'stocks-service', url: `http://localhost:${PORT}` })
    });
    const data = await r.json();
    SERVICE_ID = data.id;
    console.log(`Registered with ID: ${SERVICE_ID}`);
  } catch (e) { console.error('Register failed:', e.message); }
}

async function heartbeat() {
  if (!SERVICE_ID) return;
  try {
    await fetch(`${REGISTRY_URL}/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ type: 'stocks-service', id: SERVICE_ID })
    });
    console.log('Heartbeat acknowledged');
  } catch (e) { console.error('Heartbeat failed:', e.message); }
}

app.listen(PORT, async () => {
  console.log(`stocks-service running at http://localhost:${PORT}`);
  await register();
  setInterval(heartbeat, 5000);
});
