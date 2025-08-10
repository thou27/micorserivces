const express = require('express');
const { v4: uuidv4 } = require('uuid');
const verifyToken = require('./middleware/verifyToken');

const router = express.Router();

const users = new Map(); // In-memory storage

// Create user (requires token)
router.post('/', verifyToken, (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password required' });
  }

  const id = uuidv4();
  users.set(id, { id, name, email, password });
  res.status(201).json({ id, name, email });
});

// Get user by ID
router.get('/:id', verifyToken, (req, res) => {
  const user = users.get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

// Update user by ID
router.put('/:id', verifyToken, (req, res) => {
  const user = users.get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const { name, email, password } = req.body;
  if (name) user.name = name;
  if (email) user.email = email;
  if (password) user.password = password;
  res.json(user);
});

// List all users
router.get('/', verifyToken, (req, res) => {
  const all = Array.from(users.values()).map(({ password, ...u }) => u);
  res.json(all);
});

//  Lookup by username
router.get('/by-username/:username', verifyToken, (req, res) => {
  const input = req.params.username.toLowerCase();
  const match = Array.from(users.values()).find(
    u => u.name.toLowerCase() === input || u.email.toLowerCase() === input
  );
  if (!match) return res.status(404).json({ error: 'User not found' });
  res.json(match);
});

module.exports = router;
