const express = require('express');
const fetch = require('node-fetch');
const userRoutes = require('./user');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 5004;
const REGISTRY_URL = 'http://localhost:3000';

let SERVICE_ID = null;

// Mount /users routes
app.use('/users', userRoutes);

// Start and register with registry
app.listen(PORT, async () => {
  console.log(`user-service running at http://localhost:${PORT}`);

  try {
    const res = await fetch(`${REGISTRY_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'user-service',
        url: `http://localhost:${PORT}`
      })
    });

    const data = await res.json();
    SERVICE_ID = data.id;
    console.log(`Registered with ID: ${SERVICE_ID}`);
  } catch (err) {
    console.error('Failed to register:', err.message);
  }

 
  setInterval(() => {
    if (!SERVICE_ID) return;
    fetch(`${REGISTRY_URL}/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'user-service', id: SERVICE_ID })
    })
      .then(res => res.json())
      .then(data => console.log('Heartbeat acknowledged:', data.message || data.error))
      .catch(err => console.error('Heartbeat error:', err.message));
  }, 5000);
});
