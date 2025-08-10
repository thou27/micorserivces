// common/loadBalancer.js
const jwt = require('jsonwebtoken');
const { ConsistentHashRing } = require('./consistentHash');
const rr = require('./roundRobin');

const JWT_SECRET = process.env.JWT_SECRET || 'supersecret';
const rings = new Map(); // serviceType -> { ring, ids:Set }

function buildRing(serviceType, instances, vnodes = 100) {
  const healthy = (instances || []).filter(s => s.status === 'healthy');
  const ids = new Set(healthy.map(s => s.id));
  const cached = rings.get(serviceType);
  if (cached && healthy.length === cached.ids.size && healthy.every(s => cached.ids.has(s.id))) {
    return cached.ring;
  }
  const ring = new ConsistentHashRing({ vnodes });
  for (const s of healthy) ring.addNode({ id: s.id, url: s.url, type: serviceType });
  rings.set(serviceType, { ring, ids });
  return ring;
}

function extractHashKey(req, typeBase) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    try {
      const token = auth.split(' ')[1];
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded?.usernameCanonical) return `${typeBase}:${decoded.usernameCanonical}`;
      if (decoded?.username) return `${typeBase}:${String(decoded.username).trim().toLowerCase()}`;
    } catch {}
  }
  if (req.headers['x-hash-key']) return `${typeBase}:${String(req.headers['x-hash-key']).trim().toLowerCase()}`;
  if (req.query?.key) return `${typeBase}:${String(req.query.key).trim().toLowerCase()}`;
  const parts = req.path.split('/').filter(Boolean);
  if (parts.length > 1) return `${typeBase}:${String(parts[1]).trim().toLowerCase()}`;
  const ip = req.ip || req.connection?.remoteAddress || '0.0.0.0';
  return `${typeBase}:${ip}`;
}

function selectInstance(allServices, serviceType, req) {
  const list = (allServices[serviceType] || []).filter(s => s.status === 'healthy');
  const strategy = (req.headers['x-lb-strategy'] || process.env.LB_STRATEGY || 'ch').toLowerCase();

  if (strategy === 'rr') return rr.pick(list, serviceType);

  const ring = buildRing(serviceType, list);
  const typeBase = serviceType.replace(/-service$/, '');
  const key = extractHashKey(req, typeBase);
  const node = ring.getNode(key);
  if (process.env.LB_DEBUG) console.log(`[LB] ${strategy} ${serviceType} key=${key} -> ${node?.url}`);
  return node;
}

module.exports = { selectInstance };

