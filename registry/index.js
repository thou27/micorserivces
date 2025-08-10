const express = require('express');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const PORT = 3000;
const services = new Map();

app.use(express.json());

// ✅ Serve static frontend if needed
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ✅ Register a service
app.post('/register', (req, res) => {
  const { type, url } = req.body;
  if (!type || !url) {
    return res.status(400).json({ error: 'type and url are required' });
  }

  const id = uuidv4();
  const newService = {
    id,
    url,
    lastSeen: Date.now(),
    status: 'healthy'
  };

  if (!services.has(type)) {
    services.set(type, []);
  }

  services.get(type).push(newService);

  console.log(`[REGISTERED] ${type} - ${url} (${id})`);
  res.status(201).json({ message: 'Service registered', id });
});

// Deregister a service
app.post('/deregister', (req, res) => {
  const { type, id } = req.body;

  if (!type || !id || !services.has(type)) {
    return res.status(400).json({ error: 'Invalid type or id' });
  }

  const updated = services.get(type).filter(s => s.id !== id);
  if (updated.length > 0) {
    services.set(type, updated);
  } else {
    services.delete(type); // remove entire type if no services left
  }
  console.log(`[DEREGISTERED] ${type} - ID: ${id}`);
  res.status(200).json({ message: 'Service deregistered' });
});

// Heartbeat endpoint
app.post('/heartbeat', (req, res) => {
  const { type, id } = req.body;

  if (!type || !id || !services.has(type)) {
    return res.status(400).json({ error: 'Invalid type or id' });
  }

  const serviceList = services.get(type);
  const service = serviceList.find(s => s.id === id);

  if (service) {
    service.lastSeen = Date.now();
    service.status = 'healthy';
    return res.status(200).json({ message: 'Heartbeat received' });
  } else {
    return res.status(404).json({ error: 'Service not found' });
  }
});

// Get all registered services + health status
app.get('/services', (req, res) => {
  const result = {};
  for (const [type, list] of services.entries()) {
    result[type] = list.map(s => ({
      id: s.id,
      url: s.url,
      status: s.status,
      lastSeen: new Date(s.lastSeen).toLocaleTimeString()
    }));
  }
  res.json(result);
});


// Health checker: runs every 5 seconds
setInterval(() => {
  const now = Date.now();
  const TIMEOUT = 10000; // 10 seconds = unhealthy
  const MAX_UNHEALTHY_DURATION = 60000; // 1 minute = remove

  console.log(`[DEBUG] Checking services... Total types: ${services.size}`);

  for (const [type, instances] of services.entries()) {
    // Use classic for-loop so we can modify array while iterating
    for (let i = instances.length - 1; i >= 0; i--) {
      const service = instances[i];
      const age = now - service.lastSeen;
      const isAlive = age <= TIMEOUT;

      console.log(`→ ${type} - ${service.id} - last seen ${age}ms ago - status: ${service.status}`);

      if (!isAlive && service.status !== 'unhealthy') {
        service.status = 'unhealthy';
        console.log(` ${type} - ${service.id} marked UNHEALTHY`);
      }

      if (isAlive && service.status === 'unhealthy') {
        service.status = 'healthy';
        console.log(`${type} - ${service.id} marked HEALTHY again`);
      }

      // Auto-deregister if unhealthy too long
      if (
        !isAlive &&
        service.status === 'unhealthy' &&
        age > MAX_UNHEALTHY_DURATION
      ) {
        console.log(`🗑️ ${type} - ${service.id} removed after long unhealthy period`);
        instances.splice(i, 1); // remove from array

        if (instances.length === 0) {
          services.delete(type); // remove type if no instances left
        }
      }
    }
  }
}, 5000);


  

// Start the registry server
app.listen(PORT, () => {
  console.log(`Service Registry running at http://localhost:${PORT}`);
});

