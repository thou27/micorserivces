// common/roundRobin.js
const counters = new Map(); // serviceType -> current index

function pick(instances, serviceType) {
  if (!instances || instances.length === 0) return null;
  const idx = counters.get(serviceType) ?? 0;
  const chosen = instances[idx % instances.length];
  counters.set(serviceType, (idx + 1) % instances.length);
  return chosen;
}

function reset(serviceType) { counters.delete(serviceType); }
function resetAll() { counters.clear(); }

module.exports = { pick, reset, resetAll };
