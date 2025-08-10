// client/client.js
const express = require('express');
const fetch = require('node-fetch');
const path = require('path');
const { selectInstance } = require('../common/loadBalancer');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 4000;
const REGISTRY_URL = process.env.REGISTRY_URL || 'http://localhost:3000';

app.use(express.static(path.join(__dirname, 'public')));

// registry passthroughs
app.get('/registry/services', async (_req, res) => {
  try {
    const r = await fetch(`${REGISTRY_URL}/services`);
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (e) { res.status(500).json({ error: 'Failed to reach registry' }); }
});
app.post('/registry/register', async (req, res) => {
  try {
    const r = await fetch(`${REGISTRY_URL}/register`, {
      method: 'POST', headers: { 'Content-Type':'application/json' },
      body: JSON.stringify(req.body)
    });
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (e) { res.status(500).json({ error: 'Failed to register service' }); }
});
app.post('/registry/deregister', async (req, res) => {
  try {
    const r = await fetch(`${REGISTRY_URL}/deregister`, {
      method: 'POST', headers: { 'Content-Type':'application/json' },
      body: JSON.stringify(req.body)
    });
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (e) { res.status(500).json({ error: 'Failed to deregister service' }); }
});

// auth
app.post('/auth', async (req, res) => proxyToServicePath(req, res, 'auth-service', '/login', 'POST', req.body));
app.post('/register', async (req, res) => proxyToServicePath(req, res, 'auth-service', '/register', 'POST', req.body));

// convenience routes for UI
app.get('/weather', (req, res) => handleProxy(req, res, 'weather'));
app.get('/stocks', (req, res) => handleProxy(req, res, 'stocks'));
app.get('/user/:id', (req, res) => handleProxy(req, res, 'user', `/${req.params.id}`));
app.put('/user/:id', (req, res) => handleProxy(req, res, 'user', `/${req.params.id}`, 'PUT', req.body));
app.post('/user', (req, res) => handleProxy(req, res, 'user', '', 'POST', req.body));

function resolveEndpoint(type) {
  if (type === 'weather') return 'temperature';
  if (type === 'user')    return 'users';
  if (type === 'stocks')  return 'compare';
  return type;
}

async function handleProxy(req, res, type, extra = '', method = 'GET', body = null) {
  const serviceType = `${type}-service`;
  try {
    const reg = await fetch(`${REGISTRY_URL}/services`);
    const all = await reg.json();

    const instance = selectInstance(all, serviceType, req);
    if (!instance) return res.status(503).json({ error: `No healthy ${serviceType} available` });

    const endpoint = resolveEndpoint(type);
    const q = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    const url = `${instance.url}/${endpoint}${extra || ''}${extra ? '' : q}`;

    const headers = { 'Content-Type': 'application/json' };
    if (req.headers.authorization) headers['Authorization'] = req.headers.authorization;
    if (req.headers['x-lb-strategy']) headers['X-LB-Strategy'] = req.headers['x-lb-strategy'];

    const opts = { method, headers };
    if (body) opts.body = JSON.stringify(body);

    let r;
    try { r = await fetch(url, opts); }
    catch (e) {
      const fallbacks = (all[serviceType] || []).filter(s => s.status === 'healthy' && s.id !== instance.id);
      if (!fallbacks.length) throw e;
      r = await fetch(`${fallbacks[0].url}/${endpoint}${extra || ''}${extra ? '' : q}`, opts);
    }

    const text = await r.text();
    let data; try { data = JSON.parse(text); } catch { data = { raw: text }; }
    return res.status(r.status).json(data);
  } catch (e) {
    console.error('Proxy error:', e.message);
    return res.status(500).json({ error: 'Proxy failure' });
  }
}

async function proxyToServicePath(req, res, serviceType, pathSuffix, method = 'GET', body = null) {
  try {
    const reg = await fetch(`${REGISTRY_URL}/services`);
    const all = await reg.json();

    const instance = selectInstance(all, serviceType, req);
    if (!instance) return res.status(503).json({ error: `No healthy ${serviceType} available` });

    const headers = { 'Content-Type': 'application/json' };
    if (req.headers.authorization) headers['Authorization'] = req.headers.authorization;
    const opts = { method, headers };
    if (body) opts.body = JSON.stringify(body);

    let r;
    try { r = await fetch(`${instance.url}${pathSuffix}`, opts); }
    catch (e) {
      const fallbacks = (all[serviceType] || []).filter(s => s.status === 'healthy' && s.id !== instance.id);
      if (!fallbacks.length) throw e;
      r = await fetch(`${fallbacks[0].url}${pathSuffix}`, opts);
    }

    const text = await r.text();
    let data; try { data = JSON.parse(text); } catch { data = { raw: text }; }
    return res.status(r.status).json(data);
  } catch (e) {
    console.error('proxyToServicePath error:', e.message);
    return res.status(500).json({ error: 'Proxy failure' });
  }
}

// ---- registry passthrough (no CORS at 3000, so proxy via gateway) ----
app.get('/registry/services', async (req, res) => {
  try {
    const r = await fetch(`${REGISTRY_URL}/services`);
    const data = await r.json();
    res.json(data);
  } catch (e) {
    res.status(502).json({ error: 'Registry fetch failed' });
  }
});

app.post('/registry/register', async (req, res) => {
  try {
    const r = await fetch(`${REGISTRY_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify(req.body)
    });
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: 'Registry register failed' });
  }
});

app.post('/registry/heartbeat', async (req, res) => {
  try {
    const r = await fetch(`${REGISTRY_URL}/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify(req.body)
    });
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: 'Registry heartbeat failed' });
  }
});


app.get('/eco/select', async (req, res) => {
  try {
    const reg = await fetch(`${REGISTRY_URL}/services`);
    const all = await reg.json();
    const inst = selectInstance(all, 'eco-service', req); // RR or CH based on headers/env
    if (!inst) return res.status(503).json({ error: 'No healthy eco-service available' });
    res.json({ url: inst.url });
  } catch (e) {
    res.status(502).json({ error: 'eco select failed' });
  }
});


app.listen(PORT, () => console.log(`Client API Gateway running at http://localhost:${PORT}`));
