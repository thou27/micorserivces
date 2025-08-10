const express = require('express');
const fetch = require('node-fetch');
const jwt = require('jsonwebtoken');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 5002;
const REGISTRY_URL = 'http://localhost:3000';
const API_KEY = '32ac21aaa52076288239e33589160214';
const JWT_SECRET = 'supersecret'; // Same secret as in auth-service
let SERVICE_ID = null;

// JWT middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer <token>

  if (!token) return res.status(401).json({ error: 'Missing token' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
}

//  Weather route with auth
app.get('/temperature', authenticateToken, async (req, res) => {
  const city = req.query.city || 'Toronto';

  try {
    const response = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${API_KEY}&units=metric`
    );

    const data = await response.json();

    if (data.main && data.weather) {
      res.json({
        temperature: `${data.main.temp}°C`,
        description: data.weather[0].description,
        city: data.name,
        user: req.user.username,
        from: `port ${PORT}`
      });
    } else {
      res.status(404).json({ error: 'City not found' });
    }
  } catch (err) {
    console.error('Weather API error:', err.message);
    res.status(500).json({ error: 'Failed to fetch weather' });
  }
});

// Register & heartbeat (optional, if you haven’t added it yet)
const { v4: uuidv4 } = require('uuid');
const register = async () => {
  try {
    const res = await fetch(`${REGISTRY_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'weather-service', url: `http://localhost:${PORT}` })
    });
    const data = await res.json();
    SERVICE_ID = data.id;
    console.log(`Registered with ID: ${SERVICE_ID}`);
  } catch (err) {
    console.error('Failed to register:', err.message);
  }
};

const heartbeat = async () => {
  if (!SERVICE_ID) return;
  try {
    await fetch(`${REGISTRY_URL}/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'weather-service', id: SERVICE_ID })
    });
    console.log('Heartbeat acknowledged');
  } catch (err) {
    console.error('Heartbeat failed:', err.message);
  }
};

// ⏱️ Start server
app.listen(PORT, async () => {
  console.log(`weather-service running at http://localhost:${PORT}`);
  await register();
  setInterval(heartbeat, 5000);
});

