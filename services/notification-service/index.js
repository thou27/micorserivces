const express = require('express');
const fetch = require('node-fetch');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 5006;
const REGISTRY_URL = 'http://localhost:3000';
let SERVICE_ID = null;

// POST /notify — Simulate sending a notification
app.post('/notify', (req, res) => {
  const { to, type, message } = req.body;

  if (!to || !type || !message) {
    return res.status(400).json({ error: 'to, type, and message are required' });
  }

  console.log(`[Simulated] Sending ${type} to ${to}: "${message}"`);
  res.status(200).json({ success: true, message: 'Notification sent (simulated)' });
});

// Start server and register with service registry
app.listen(PORT, async () => {
  console.log(`notification-service running at http://localhost:${PORT}`);

  // Register with registry
  try {
    const res = await fetch(`${REGISTRY_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'notification-service',
        url: `http://localhost:${PORT}`
      })
    });

    const data = await res.json();
    SERVICE_ID = data.id;
    console.log(`Registered with ID: ${SERVICE_ID}`);
  } catch (err) {
    console.error('Registration failed:', err.message);
  }

  // Send heartbeat every 5 seconds
  setInterval(() => {
    if (!SERVICE_ID) return;

    fetch(`${REGISTRY_URL}/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'notification-service', id: SERVICE_ID })
    })
      .then(res => res.json())
      .then(data => console.log('Heartbeat:', data.message || data.error))
      .catch(err => console.error('Heartbeat error:', err.message));
  }, 5000);
});
